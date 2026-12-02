*** Settings ***
Documentation       Artist dashboard and studios browsing artists (part E). Reads only.
...                 E-01 needs the saved dancer session to be an approved artist (13_artist_accounts R-04); after
...                 14_venues_requests V-03 it has an accepted workshop to check. E-02 needs a studio login, and the
...                 artist's cueD ID from that session or --variable ARTIST_CODE:XXXXXX.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Tags           artists    dashboard


*** Variables ***
${ARTIST_CODE}      ${EMPTY}


*** Test Cases ***
E-01 Overview numbers, and a names-only attendee list
    Open Signed In Page    ${DANCER_STATE}    /artist
    ${url}=    Get Url
    Skip If    '/artist/apply' in '''${url}'''    The saved dancer session isn't an approved artist.
    Get Text    .tiles    contains    upcoming workshops
    Get Text    .tiles    contains    seats filled
    Get Text    .tiles    contains    estimated, settled by the studio
    ${code}=    Get Text    .artistcode b
    Set Suite Variable    ${SEEN_CODE}    ${code}
    ${n}=    Get Element Count    a.awrow
    Skip If    ${n} == 0    No workshops linked to this artist yet (run 14_venues_requests V-03).
    ${row}=    Get Text    tbody tr >> nth=0
    Click    a.awrow >> nth=0
    Wait For Condition    Url    contains    /artist/workshops/
    Get Text    main    contains    Who's coming
    Get Text    main    contains    seats filled
    # Names only: no email addresses or phone numbers anywhere on the page.
    ${text}=    Get Text    main
    Should Not Match Regexp    ${text}    [A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}
    Should Not Match Regexp    ${text}    (\\+91[ -]?)?[6-9][0-9]{9}\\b
    Should Not Contain    ${text}    Ticket

E-02 The studio finds the artist under Artists by cueD ID
    Skip If    '${STUDIO_USER}' == ''    Pass --variable STUDIO_USER:... --variable STUDIO_PASS:...
    ${seen}=    Get Variable Value    ${SEEN_CODE}    ${EMPTY}
    ${code}=    Set Variable If    '${ARTIST_CODE}' != ''    ${ARTIST_CODE}    ${seen}
    Skip If    '${code}' == ''    No cueD ID to search for (pass --variable ARTIST_CODE:XXXXXX).
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/dashboard/artists?q=${code}
    Wait For Page
    Get Text    .dashtabs a[aria-current="page"]    ==    Artists
    Get Text    article.artistcard >> nth=0    contains    ${code}
    Click    article.artistcard >> nth=0 >> a:has-text("View profile")
    Wait For Condition    Url    contains    /dashboard/artists/${code}
    Get Text    main    contains    Create a workshop with them
    Get Text    main    contains    Recent workshops on cueD
    Click    a:has-text("Create a workshop with them")
    Wait For Condition    Url    contains    /submit?artist=${code}
    Get Text    .apick-sel .apick-code    ==    ${code}
