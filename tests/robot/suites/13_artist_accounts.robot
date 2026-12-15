*** Settings ***
Documentation       Artist accounts (part C): the Artist sign-in tab, the /artist guard, applying, admin approval and
...                 the claim flow. R-01 to R-03 only read. R-04 and R-05 send a real application and approve it, so they
...                 run only with --variable WRITE_TESTS:True, using the saved dancer and admin sessions
...                 (run.bat signin first). Use a dancer test account that isn't an artist yet.
...                 R-05 also needs --variable CLAIM_HANDLE:<instagram handle of a listed artist a studio added>.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Tags           artists    sign-in


*** Variables ***
${CLAIM_HANDLE}     ${EMPTY}
${APP_NAME}         Robot Test Artist


*** Test Cases ***
R-01 Sign-in has an Artist tab, and Dancer points artists to it
    Open Guest Page    /login
    Get Text    .seg[aria-label="Who is signing in"]    contains    Artist
    Get Text    main    contains    Are you an artist?
    Click    .seg a:text-is("Artist")
    Wait For Condition    Url    contains    as=artist
    Get Text    main    contains    For choreographers and teachers
    Get Element Count    button:has-text("Continue with Google")    ==    1

R-02 Signed out, /artist asks you to sign in as an artist
    Open Guest Page    /artist
    Wait For Condition    Url    contains    /login?as=artist
    Get Attribute    .seg a:text-is("Artist")    aria-selected    ==    true

R-03 A dancer who isn't an artist is sent to the application
    [Tags]    me
    Open Signed In Page    ${DANCER_STATE}    /artist
    Wait For Condition    Url    contains    /artist/apply
    ${text}=    Get Text    main
    Should Match Regexp    ${text}    (Are you already on cueD|Your application is in|Application received|Apply again)
    Go To    ${BASE_URL}/me
    Wait For Page
    ${m}=    Get Text    main
    Should Match Regexp    ${m}    (Are you an artist\\? Apply here|Open your artist dashboard)

R-04 Apply as a new artist, approve in admin, reach /artist
    [Tags]    writes
    Skip If    not ${WRITE_TESTS}    Sends a real application. Run with --variable WRITE_TESTS:True.
    Open Signed In Page    ${DANCER_STATE}    /artist/apply?fresh=1
    ${already}=    Get Element Count    text=Your application is in
    Skip If    ${already} > 0    This dancer account already has an application waiting.
    Fill Text    input[name="name"]    ${APP_NAME}
    ${n}=    Evaluate    random.randint(100000, 999999)    modules=random
    Fill Text    input[name="instagram"]    @robot.artist.${n}
    ${phone}=    Evaluate    "9" + str(random.randint(100000000, 999999999))    modules=random
    Fill Text    input[name="phone"]    ${phone}
    Fill Text    textarea[name="bio"]    Robot test application. Safe to reject.
    Click    button:has-text("Send application")
    Wait For Condition    Url    contains    sent=1
    Get Text    main    contains    Application received
    Approve In Admin    @robot.artist.${n}    Approve
    Open Signed In Page    ${DANCER_STATE}    /artist
    Wait For Condition    Url    not contains    /apply
    Get Text    .artistcode b    matches    ^[2-9A-HJ-NP-Z]{6}$
    Get Text    .pills    contains    Artist

R-05 Claiming a listed artist links the same cueD ID (no second artist)
    [Tags]    writes
    Skip If    not ${WRITE_TESTS}    Sends a real application. Run with --variable WRITE_TESTS:True.
    Skip If    '${CLAIM_HANDLE}' == ''    Pass --variable CLAIM_HANDLE:<handle of a listed artist>.
    Open Signed In Page    ${DANCER_STATE}    /artist/apply?ig=${CLAIM_HANDLE}
    Wait For Elements State    text=Is this you?    visible
    ${code}=    Get Text    .apick-sel .apick-code
    Click    a:has-text("Yes, that's me")
    Wait For Condition    Url    contains    claim=${code}
    Get Attribute    input[name="claim"]    value    ==    ${code}
    Fill Text    input[name="phone"]    9876501234
    Click    button:has-text("Send application")
    Wait For Condition    Url    contains    sent=1
    Approve In Admin    @${CLAIM_HANDLE}    Approve and link ${code}
    Open Signed In Page    ${DANCER_STATE}    /artist
    Get Text    .artistcode b    ==    ${code}


*** Keywords ***
Approve In Admin
    [Arguments]    ${handle}    ${button}
    Open Signed In Page    ${ADMIN_STATE}    /admin?tab=artists
    ${card}=    Set Variable    details.appcard:has(summary:has-text("${handle}"))
    Wait For Elements State    ${card}    attached
    ${open}=    Get Element Count    ${card}[open]
    IF    ${open} == 0    Click    ${card} > summary
    Click    ${card} button:has-text("${button}")
    Wait For Condition    Url    contains    artist=approved
