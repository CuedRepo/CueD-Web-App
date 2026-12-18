*** Settings ***
Documentation       Shared settings and keywords for the cueD live-site tests.
...                 Every test opens a fresh browser context, so guest tests never see a signed-in session.
Library             Browser    timeout=15s    run_on_failure=Take Screenshot    auto_closing_level=TEST
Library             OperatingSystem
Library             String
Library             Collections


*** Variables ***
# Override any of these on the command line, e.g.  --variable BASE_URL:http://localhost:3000
${BASE_URL}             https://www.getcued.in
${HEADLESS}             ${False}
# Pause between steps so you can follow along. Use 0ms for a fast run.
${SLOWMO}               300ms
${BROWSER}              chromium
# Set to "chrome" or "msedge" to drive your installed Chrome/Edge instead of the bundled Chromium.
${CHANNEL}              ${EMPTY}
${AUTH_DIR}             ${CURDIR}${/}..${/}.auth
${DANCER_STATE}         ${AUTH_DIR}${/}dancer.json
${ADMIN_STATE}          ${AUTH_DIR}${/}admin.json
# How long the sign-in tests wait for you to finish signing in by hand.
${SIGNIN_WAIT}          240s
# Studio logins (optional). Pass with --variable STUDIO_USER:"Vins Dance Co" --variable STUDIO_PASS:...
${STUDIO_USER}          ${EMPTY}
${STUDIO_PASS}          ${EMPTY}
${STUDIO2_USER}         ${EMPTY}
${STUDIO2_PASS}         ${EMPTY}
# A confirmed free/test booking's ticket code at STUDIO_USER, for S-19's real check-in (optional).
${TEST_TICKET}          ${EMPTY}
&{DESKTOP}              width=1280    height=860
&{PHONE}                width=375    height=812
# Safe values used on sample listings only. Nothing is sent for samples.
${T_NAME}               Robot Test
${T_AGE}                25
${T_PHONE}              9876543210
${T_EMAIL}              robot.test@example.com
${SAMPLE_CARD}          article.card:has(.tag:text-is("Sample"))
${REAL_CARD}            article.card:not(:has(.tag:text-is("Sample")))
# Set to True to let cases that save a real booking run (only on a preview or test database).
${WRITE_TESTS}          ${False}


*** Keywords ***
Open cueD Browser
    [Documentation]    Starts a visible browser (unless HEADLESS is true). Called once per suite.
    @{args}=    Create List
    IF    '${BROWSER}' == 'chromium'
        # Keeps Google sign-in from refusing the automated browser as often.
        Append To List    ${args}    --disable-blink-features=AutomationControlled
    END
    IF    '${CHANNEL}' != ''
        New Browser    ${BROWSER}    headless=${HEADLESS}    slowMo=${SLOWMO}    channel=${CHANNEL}    args=${args}
    ELSE
        New Browser    ${BROWSER}    headless=${HEADLESS}    slowMo=${SLOWMO}    args=${args}
    END

Open Guest Page
    [Documentation]    Fresh signed-out context, then opens BASE_URL + path.
    [Arguments]    ${path}=/    ${viewport}=${DESKTOP}    ${color}=light
    New Context    viewport=${viewport}    colorScheme=${color}
    New Page    ${BASE_URL}${path}
    Wait For Page

Open Signed In Page
    [Documentation]    Context restored from a session saved by 00_sign_in.robot. Skips the test if there is none.
    [Arguments]    ${state}    ${path}=/me
    ${has}=    Run Keyword And Return Status    File Should Exist    ${state}
    Skip If    not ${has}    No saved session at ${state}. Run "run.bat signin" (or ./run.sh signin) first.
    New Context    viewport=${DESKTOP}    storageState=${state}
    New Page    ${BASE_URL}${path}
    Wait For Page
    ${url}=    Get Url
    IF    '/login' in '''${url}'''
        Remove File    ${state}
        Skip    The saved session at ${state} has expired. Run "run.bat signin" again.
    END

Pick Dancer Session
    [Documentation]    Sets ${ME_STATE}: the saved dancer session, or the admin one if no dancer session was saved.
    ${has}=    Run Keyword And Return Status    File Should Exist    ${DANCER_STATE}
    ${state}=    Set Variable If    ${has}    ${DANCER_STATE}    ${ADMIN_STATE}
    Set Suite Variable    ${ME_STATE}    ${state}

Keep Session Fresh
    [Documentation]    Supabase rotates the sign-in token as pages load. Writes the new one back so the saved
    ...                session keeps working next run. Use as the teardown of signed-in tests.
    ...                Only saves while still signed in, so a dead session never overwrites a good saved one.
    [Arguments]    ${state}
    ${ok}=    Run Keyword And Return Status    Get Url    contains    ${BASE_URL}
    IF    ${ok}
        ${tmp}=    Save Storage State
        ${json}=    Get File    ${tmp}
        ${signed_in}=    Evaluate    re.search(r'"name":\\s*"sb-[^"]*-auth-token(\\.\\d+)?"', $json) is not None    modules=re
        IF    ${signed_in}
            Copy File    ${tmp}    ${state}
        ELSE
            Log    Not signed in any more, so ${state} was left as it was.    WARN
        END
    END

Wait For Interest Saved
    [Documentation]    Taps the heart and waits for the server to answer, so a reload can't cut the request off.
    ...                Built-in sample listings (ids like "sample-3", when the site runs without a database) only
    ...                count on the device and send nothing, so for those it just taps.
    [Arguments]    ${heart}
    ${id}=    Evaluate JavaScript    ${heart}    (el) => el.closest("article.card").dataset.id
    ${saved}=    Evaluate    re.fullmatch(r"[0-9a-fA-F-]{36}", $id) is not None    modules=re
    IF    not ${saved}
        Click    ${heart}
        RETURN
    END
    ${resp}=    Promise To    Wait For Response    matcher=**/interest    timeout=10s
    Click    ${heart}
    Wait For    ${resp}

Wait For Page
    [Documentation]    Waits for the page to load and settle. Maps and reels keep the network busy, so
    ...                "settled" gives up quietly after 5 seconds.
    Wait For Load State    load
    Run Keyword And Ignore Error    Wait For Load State    networkidle    timeout=5s

Go Home
    Go To    ${BASE_URL}/
    Wait For Page

Search For
    [Arguments]    ${text}
    Fill Text    id=q    ${text}
    Sleep    400ms

Card Count
    ${n}=    Get Element Count    article.card
    RETURN    ${n}

All Cards Should Mention
    [Documentation]    Every visible workshop card contains the text (case-insensitive).
    [Arguments]    ${text}
    ${n}=    Card Count
    Should Be True    ${n} > 0    No cards shown for "${text}"
    ${ok}=    Evaluate JavaScript    ${None}
    ...    (q) => [...document.querySelectorAll('article.card')].every(c => c.innerText.toLowerCase().includes(q.toLowerCase()))
    ...    arg=${text}
    Should Be True    ${ok}    A card that doesn't mention "${text}" is still showing

Require Sample Card
    [Documentation]    Booking and Interested tests only ever touch sample listings, so nothing is written to the
    ...                live database. Skips when no sample listing is up.
    ${n}=    Get Element Count    ${SAMPLE_CARD}
    Skip If    ${n} == 0    No sample listing on the site right now. Skipped so no real booking or interest is recorded.

Require Sample Card With Book Button
    Require Sample Card
    ${n}=    Get Element Count    ${SAMPLE_CARD}:has(button.book)
    Skip If    ${n} == 0    Every sample listing is full, so there is no Book button to test.

Open Booking Sheet On Sample
    Require Sample Card With Book Button
    Click    ${SAMPLE_CARD}:has(button.book) >> nth=0 >> button.book
    Wait For Elements State    dialog.sheet    visible

Rupees
    [Documentation]    "₹1,250" -> 1250
    [Arguments]    ${text}
    ${digits}=    Replace String Using Regexp    ${text}    [^0-9]    ${EMPTY}
    RETURN    ${digits}

Wait For Manual Sign In
    [Documentation]    Leaves the browser open on the sign-in page so you can sign in by hand.
    [Arguments]    ${url_part}    ${message}
    Log To Console    \n\n>>> ${message}\n>>> Waiting up to ${SIGNIN_WAIT} ...\n
    Wait For Condition    Url    contains    ${url_part}    timeout=${SIGNIN_WAIT}
    Wait For Page

Sign In As Studio
    [Arguments]    ${user}    ${pass}
    Open Guest Page    /login?as=studio
    Fill Text    input[name="username"] >> nth=0    ${user}
    Fill Secret    input[name="password"]    $pass
    Click    button:has-text("Sign in to studio")
    Wait For Condition    Url    contains    /studio
    Wait For Page

Pending
    [Documentation]    Marks a case that can't run yet and says why. Shows as SKIP in the report.
    [Arguments]    ${why}
    Skip    PENDING: ${why}

No Sideways Scroll
    ${extra}=    Evaluate JavaScript    ${None}    () => document.documentElement.scrollWidth - window.innerWidth
    Should Be True    ${extra} <= 1    Page scrolls sideways by ${extra}px
