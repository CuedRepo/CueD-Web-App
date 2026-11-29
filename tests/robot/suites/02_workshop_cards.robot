*** Settings ***
Documentation       Workshop cards: C-01 to C-05. Interested is only tapped on sample listings. On the live
...                 site those are database rows, so each tap does reach the database. C-02 leaves the
...                 heart off again at the end, so the count goes back to where it started.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Tags           guest    cards


*** Test Cases ***
C-01 Card shows only the agreed details
    Open Guest Page    /
    ${card}=    Set Variable    article.card >> nth=0
    Get Element States    ${card} >> .artist    contains    visible
    Get Element States    ${card} >> .where    contains    visible
    Get Element States    ${card} >> .date    contains    visible
    Get Element States    ${card} >> .price    contains    visible
    Get Element States    ${card} >> button[aria-label="Interested"]    contains    visible
    Get Element States    ${card} >> button[aria-label="Watch choreo"]    contains    visible
    Get Element Count    ${card} >> .book    ==    1
    # Styles and skill levels were removed on 28 Nov
    ${text}=    Get Text    ${card}
    Should Not Match Regexp    ${text}    (?i)beginner|intermediate|advanced|all levels|bollywood|commercial|hip ?hop

C-02 Interested toggles and is remembered
    Open Guest Page    /
    Require Sample Card
    ${heart}=    Set Variable    ${SAMPLE_CARD} >> nth=0 >> button[aria-label="Interested"]
    ${start}=    Get Text    ${heart}
    Get Attribute    ${heart}    aria-pressed    ==    false
    Wait For Interest Saved    ${heart}
    Get Attribute    ${heart}    aria-pressed    ==    true
    ${up}=    Evaluate    str(int(${start}) + 1)
    Get Text    ${heart}    ==    ${up}
    Wait For Interest Saved    ${heart}
    Get Attribute    ${heart}    aria-pressed    ==    false
    Get Text    ${heart}    ==    ${start}
    Wait For Interest Saved    ${heart}
    Reload
    Wait For Page
    Get Attribute    ${heart}    aria-pressed    ==    true
    # Clean up: un-heart it again
    Wait For Interest Saved    ${heart}
    Get Attribute    ${heart}    aria-pressed    ==    false

C-03 Reel plays and stops
    Open Guest Page    /
    ${card}=    Set Variable    article.card >> nth=0
    Click    ${card} >> button[aria-label="Watch choreo"]
    Wait For Elements State    ${card} >> .video    visible
    ${has_video}=    Get Element Count    ${card} >> .video video
    IF    ${has_video} > 0
        Get Property    ${card} >> .video video    muted    ==    ${True}
        Sleep    1.5s
        Get Property    ${card} >> .video video    paused    ==    ${False}
    ELSE
        Get Element Count    ${card} >> .video iframe    ==    1
    END
    Sleep    2s    Let it play for a moment
    Click    ${card} >> button[aria-label="Stop and close video"]
    Wait For Elements State    ${card} >> .video    detached
    Get Element States    ${card} >> .poster    contains    visible

C-04 Full workshop shows Full instead of Book
    Open Guest Page    /
    ${n}=    Get Element Count    article.card:has(.book[aria-disabled="true"]:text-is("Full"))
    Skip If    ${n} == 0    No full workshop is listed right now.
    ${card}=    Set Variable    article.card:has(.book[aria-disabled="true"]:text-is("Full")) >> nth=0
    Get Text    ${card} >> .book    ==    Full
    Get Element Count    ${card} >> button.book    ==    0
    Get Text    ${card} >> .fillrow span >> nth=1    ==    Full
    Get Attribute    ${card} >> .bar i    style    contains    100%

C-05 Nearly full shows "N left" in orange or red
    Open Guest Page    /
    ${n}=    Get Element Count    .fillrow span:text-matches("^[1-5] left$")
    Skip If    ${n} == 0    No workshop has 5 or fewer spots left right now.
    ${tone}=    Get Attribute    .fillrow span:text-matches("^[1-5] left$") >> nth=0    class
    Should Match Regexp    ${tone}    hot|warm    "N left" should be coloured orange/red
