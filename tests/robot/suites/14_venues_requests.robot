*** Settings ***
Documentation       Venues and workshop requests (part D). V-01 and V-02 only read. V-03 sends a real request as an
...                 artist, accepts it as the studio (which publishes a workshop titled "TEST: robot request"), then
...                 checks the time is gone from Venues: it runs only with --variable WRITE_TESTS:True and needs the saved
...                 dancer session to be an approved artist (see 13_artist_accounts R-04) plus
...                 --variable STUDIO_USER:... --variable STUDIO_PASS:... for a studio with halls and Saturday hours.
...                 Hide the TEST workshop in /admin afterwards.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Tags           artists    venues


*** Variables ***
${SONG}             TEST: robot request


*** Test Cases ***
V-01 Studio dashboard has a Requests tab
    Skip If    '${STUDIO_USER}' == ''    Pass --variable STUDIO_USER:... --variable STUDIO_PASS:...
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/dashboard/requests
    Wait For Page
    Get Text    .dashtabs a[aria-current="page"]    contains    Requests
    Get Text    id=requests    contains    Requests
    No Sideways Scroll

V-02 An approved artist sees Venues with week arrows
    Open Signed In Page    ${DANCER_STATE}    /artist/venues
    ${url}=    Get Url
    Skip If    '/artist/apply' in '''${url}'''    The saved dancer session isn't an approved artist (run 13_artist_accounts R-04).
    Get Text    .dashtabs a[aria-current="page"]    ==    Venues
    Get Text    .weeknav b    ==    This week
    Get Element Count    .weeknav a[aria-label="Next week"]    ==    1
    Set Viewport Size    360    800
    No Sideways Scroll

V-03 Request a free Saturday, accept it as the studio, and it leaves Venues
    [Tags]    writes
    Skip If    not ${WRITE_TESTS}    Sends a request and publishes a workshop. Run with --variable WRITE_TESTS:True.
    Skip If    '${STUDIO_USER}' == ''    Pass --variable STUDIO_USER:... --variable STUDIO_PASS:...
    Open Signed In Page    ${DANCER_STATE}    /artist/venues?q=${STUDIO_USER}
    ${url}=    Get Url
    Skip If    '/artist/apply' in '''${url}'''    The saved dancer session isn't an approved artist.
    # Find a Saturday with a free window in the next 4 weeks.
    ${week}=    Set Variable    ${-1}
    FOR    ${w}    IN RANGE    0    4
        Go To    ${BASE_URL}/artist/venues?q=${STUDIO_USER}&week=${w}
        Wait For Page
        ${n}=    Get Element Count    .freestrip li:has(b:text-matches("^Sat")) a.freechip
        IF    ${n} > 0
            ${week}=    Set Variable    ${w}
            BREAK
        END
    END
    Skip If    ${week} < 0    No free Saturday at ${STUDIO_USER} in the next 4 weeks.
    ${chip}=    Set Variable    .freestrip li:has(b:text-matches("^Sat")) a.freechip >> nth=0
    ${href}=    Get Attribute    ${chip}    href
    Click    ${chip}
    Wait For Elements State    .reqsheet    visible
    ${time}=    Get Selected Options    .reqsheet select[name="time"]    value
    Select Options By    .reqsheet select[name="duration_minutes"]    value    60
    Fill Text    .reqsheet input[name="song"]    ${SONG}
    Fill Text    .reqsheet input[name="suggested_price_inr"]    0
    Click    .reqsheet button:has-text("Send request")
    Wait For Condition    Url    contains    sent=
    Get Text    main    contains    You'll get an email when they reply
    Get Element Count    .pill:has-text("Requested")    >=    1
    # The studio accepts it: the New workshop form opens filled in.
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/dashboard/requests
    Wait For Page
    ${card}=    Set Variable    article.reqcard:has-text("${SONG}")
    Wait For Elements State    ${card}    visible
    Click    ${card} a:has-text("Accept")
    Wait For Condition    Url    contains    /submit?request=
    Get Text    main    contains    Accepting
    Get Attribute    id=song    value    ==    ${SONG}
    Get Attribute    id=duration_minutes    value    ==    60
    Get Element Count    .apick-sel    ==    1
    Click    button:has-text("Publish")
    Wait For Condition    Url    contains    accepted=1
    # Back as the artist: the request is accepted and that time isn't offered any more.
    Open Signed In Page    ${DANCER_STATE}    /artist/requests
    Get Text    tr:has-text("${SONG}") .pill    ==    Accepted
    Go To    ${BASE_URL}${href}
    Wait For Page
    ${chips}=    Get Element Count    a.freechip[href="${href}"]
    Should Be True    ${chips} == 0    The same free window is still offered after the workshop was published.
