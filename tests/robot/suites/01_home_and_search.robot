*** Settings ***
Documentation       Home and search: H-01 to H-06 from the manual test plan. Guest only, reads only.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Tags           guest    home


*** Test Cases ***
H-01 Home page loads
    Open Guest Page    /
    Get Title    contains    cueD
    # Wordmark types a D-word after "cueD" (cueDance, cueDiscover...)
    Get Text    .wordmark i    !=    ${EMPTY}
    Get Element States    id=q    contains    visible
    Get Element States    .stats    contains    visible
    Get Element Count    .studiochip:not(.all)    >    0
    Get Element Count    .week h2    >    0
    ${trend}=    Get Element Count    .tcard
    IF    ${trend} > 0
        Get Text    section[aria-label="Trending"] h2    ==    Trending now
    END
    Get Element Count    article.card    >    0

H-02 Search finds by song, artist and studio
    Open Guest Page    /
    ${all}=    Card Count
    ${trend0}=    Get Element Count    .tcard
    ${artist}=    Get Text    article.card >> nth=0 >> .artist
    Search For    ${artist}
    All Cards Should Mention    ${artist}
    ${songs}=    Get Element Count    article.card .song
    IF    ${songs} > 0
        Search For    ${EMPTY}
        ${song}=    Get Text    article.card .song span >> nth=0
        Search For    ${song}
        All Cards Should Mention    ${song}
    END
    Search For    ${EMPTY}
    ${studio}=    Get Text    .studiochip:not(.all) b >> nth=0
    Search For    ${studio}
    All Cards Should Mention    ${studio}
    Search For    ${EMPTY}
    ${n}=    Card Count
    Should Be Equal As Integers    ${n}    ${all}    Clearing the search should bring every card back
    ${trend}=    Get Element Count    .tcard
    Should Be Equal As Integers    ${trend}    ${trend0}    Trending should come back after clearing the search

H-03 Search with no matches
    Open Guest Page    /
    Search For    zzzz
    Get Text    .empty    contains    Nothing matches yet
    Get Element Count    article.card    ==    0

H-04 Search survives reload
    Open Guest Page    /
    ${artist}=    Get Text    article.card >> nth=0 >> .artist
    Search For    ${artist}
    Get Url    contains    q=
    Reload
    Wait For Page
    Get Property    id=q    value    ==    ${artist}
    All Cards Should Mention    ${artist}

H-05 Trending card filters to that artist, and the logo resets it
    [Documentation]    Known issue in the plan: the filter is hidden and the logo doesn't reset it.
    [Tags]    known-issue
    Open Guest Page    /
    ${all}=    Card Count
    ${trend}=    Get Element Count    .tcard
    Skip If    ${trend} == 0    Nothing is trending right now.
    ${artist}=    Get Text    .tcard >> nth=0 >> b
    Click    .tcard >> nth=0
    All Cards Should Mention    ${artist}
    # Expected: a visible way to clear it (the artist in the search box, or a chip)
    ${shown}=    Get Property    id=q    value
    ${chip}=    Get Element Count    text=/clear|×/i
    Should Be True    '''${shown}''' == '''${artist}''' or ${chip} > 0    The artist filter is on but nothing on screen says so
    Click    a.logo
    Wait For Page
    ${n}=    Card Count
    Should Be Equal As Integers    ${n}    ${all}    Tapping the cueD logo should show all workshops again

H-06 Studio chip opens the studio page
    Open Guest Page    /
    ${studio}=    Get Text    .studiochip:not(.all) b >> nth=0
    Click    .studiochip:not(.all) >> nth=0
    Wait For Condition    Url    contains    /studios/
    Wait For Page
    Get Text    .hero h1    ==    ${studio}
    Get Element Count    a:has-text("Directions")    >    0
    ${n}=    Card Count
    IF    ${n} > 0
        All Cards Should Mention    ${studio}
    END
