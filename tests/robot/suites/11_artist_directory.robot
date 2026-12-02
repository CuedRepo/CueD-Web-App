*** Settings ***
Documentation       Shared artist directory (part A): the artist picker on the workshop form. Needs a studio login:
...                 --variable STUDIO_USER:"Vins Dance Co" --variable STUDIO_PASS:"..."
...                 A-01 and A-03 only read (A-03's "add" finds an existing artist, so nothing is created).
...                 A-02 publishes a real workshop: it runs only with --variable WRITE_TESTS:True (use a preview
...                 site), and its listing is titled "TEST: ..." so it's easy to hide in /admin afterwards.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Setup          Skip If    '${STUDIO_USER}' == ''    Pass --variable STUDIO_USER:... --variable STUDIO_PASS:... to run the artist tests.
Test Tags           studio    artists


*** Variables ***
# Who to search for in the picker: a name, @handle or cueD ID of an artist already on cueD (sample artists work).
${ARTIST_QUERY}     Himanshu
${OPTION}           .apick-list li[role="option"]:not(.apick-add)


*** Keywords ***
Open New Workshop Form
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/submit
    Wait For Page
    Wait For Elements State    id=artist_search    visible

Search Artist
    [Arguments]    ${query}
    Fill Text    id=artist_search    ${query}
    Wait For Elements State    .apick-list    visible
    ${n}=    Get Element Count    ${OPTION}
    Skip If    ${n} == 0    No artist on cueD matches "${query}". Pass --variable ARTIST_QUERY:<name or cueD ID>.


*** Test Cases ***
A-01 The picker finds an artist by name and shows their cueD ID
    [Documentation]    Reads only: types in the picker and checks the result list. Nothing is saved.
    Open New Workshop Form
    Get Attribute    id=artist_search    role    ==    combobox
    Search Artist    ${ARTIST_QUERY}
    Get Text    ${OPTION} >> nth=0    contains    ${ARTIST_QUERY}
    Get Text    ${OPTION} >> nth=0 >> .apick-code    matches    ^[2-9A-HJ-NP-Z]{6}$
    Get Text    .apick-list li.apick-add    ==    + Add a new artist
    # Keyboard: arrow down then Enter picks the first artist.
    Keyboard Key    press    ArrowDown
    Keyboard Key    press    Enter
    Wait For Elements State    .apick-sel    visible
    Get Text    .apick-sel    contains    ${ARTIST_QUERY}
    ${id}=    Get Attribute    input[type="hidden"][name="choreographer_id"]    value
    Should Match Regexp    ${id}    ^[0-9a-f-]{36}$

A-02 Pick an artist and publish a workshop
    [Documentation]    Publishes a real listing. Only with --variable WRITE_TESTS:True (preview site); hide it in /admin after.
    [Tags]    writes
    Skip If    not ${WRITE_TESTS}    Publishes a real workshop. Run with --variable WRITE_TESTS:True on a preview site.
    Open New Workshop Form
    Search Artist    ${ARTIST_QUERY}
    Click    ${OPTION} >> nth=0
    ${code}=    Get Text    .apick-sel .apick-code
    Fill Text    id=song    TEST: robot artist picker
    ${day}=    Evaluate JavaScript    ${None}    () => new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10)
    Fill Text    id=date    ${day}
    Fill Text    id=time    18:00
    Fill Text    id=price_inr    0
    Click    button:has-text("Publish")
    Wait For Condition    Url    contains    /dashboard/workshops
    Get Text    main    contains    ${ARTIST_QUERY}
    Log    Published with artist ${code}. Hide "TEST: robot artist picker" in /admin.

A-03 Adding an artist whose Instagram is already on cueD picks them instead
    [Documentation]    Takes the @handle of an artist from the search, then tries to add a "new" artist with that
    ...                handle in another case. The duplicate guard returns the existing artist, so nothing is created.
    Open New Workshop Form
    Search Artist    ${ARTIST_QUERY}
    ${handle}=    Evaluate JavaScript    ${None}
    ...    () => { for (const li of document.querySelectorAll('.apick-list li[role="option"]:not(.apick-add)')) { const m = li.textContent.match(/@([A-Za-z0-9._]+)/); if (m) return m[1]; } return ""; }
    Skip If    '${handle}' == ''    None of the matches has an Instagram handle to test with.
    ${code}=    Evaluate JavaScript    ${None}
    ...    (h) => [...document.querySelectorAll('.apick-list li[role="option"]:not(.apick-add)')].find((li) => li.textContent.includes('@' + h))?.querySelector('.apick-code')?.textContent ?? ""
    ...    arg=${handle}
    Click    .apick-list li.apick-add
    Wait For Elements State    id=new_artist_name    visible
    Fill Text    id=new_artist_name    Robot Duplicate Check
    ${upper}=    Convert To Upper Case    ${handle}
    Fill Text    id=new_artist_instagram    @${upper}
    Click    button:has-text("Add artist")
    Wait For Elements State    .apick-sel    visible
    Get Text    .apick-msg    ==    Already on cueD, we picked them for you.
    Get Text    .apick-sel .apick-code    ==    ${code}
