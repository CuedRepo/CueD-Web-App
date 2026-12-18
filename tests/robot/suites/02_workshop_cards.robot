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
    # On the poster: song and artist bottom left, Interested and Share together top right.
    Get Element States    ${card} >> .poster .ptitle .song    contains    visible
    Get Element States    ${card} >> .poster .ptitle .artist    contains    visible
    Get Element States    ${card} >> .poster .pacts button[aria-label="Interested"]    contains    visible
    Get Element States    ${card} >> .poster .pacts button.sharebtn    contains    visible
    # In the body: date and time, then the studio and area.
    Get Text    ${card} >> .cbody .when    matches    ^[A-Z][a-z]{2} \\d{1,2} [A-Z][a-z]{2} · .+[AP]M$
    Get Element States    ${card} >> .cbody .where    contains    visible
    Get Element States    ${card} >> .price    contains    visible
    Get Element Count    ${card} >> .cfoot button[aria-label="Interested"]    ==    0
    ${kind}=    Get Attribute    ${card}    data-video
    IF    '${kind}' != 'none'    Get Element States    ${card} >> button.watch    contains    visible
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
    ${n}=    Get Element Count    article.card:not([data-video="none"])
    Skip If    ${n} == 0    No workshop has a video right now.
    ${card}=    Set Variable    article.card:not([data-video="none"]) >> nth=0
    Click    ${card} >> button.watch
    Wait For Elements State    ${card} >> .video    visible
    ${has_video}=    Get Element Count    ${card} >> .video video
    IF    ${has_video} > 0
        Sleep    1.5s
        Get Property    ${card} >> .video video    paused    ==    ${False}
    ELSE
        Get Element Count    ${card} >> .video iframe    ==    1
    END
    Sleep    2s    Let it play for a moment
    Click    ${card} >> button[aria-label="Close video"]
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
    # Round 3: a full workshop says the studio may still let people in, with a contact link
    Get Text    ${card} >> .fullnote    contains    Walk-ins?
    ${href}=    Get Attribute    ${card} >> .fullnote a    href
    Should Match Regexp    ${href}    ^(https://wa\\.me/[0-9]{10,15}\\?text=|tel:\\+?[0-9]{8,15}$|/studios/[a-z0-9-]+$)

C-05 Nearly full shows "N left" in orange or red
    Open Guest Page    /
    ${n}=    Get Element Count    .fillrow span:text-matches("^[1-5] left$")
    Skip If    ${n} == 0    No workshop has 5 or fewer spots left right now.
    ${tone}=    Get Attribute    .fillrow span:text-matches("^[1-5] left$") >> nth=0    class
    Should Match Regexp    ${tone}    hot|warm    "N left" should be coloured orange/red

C-06 Every card has a 4:3 poster, uploaded or drawn
    [Tags]    poster
    Open Guest Page    /
    ${n}=    Get Element Count    article.card .poster
    Should Be True    ${n} > 0    No cards listed
    ${ratio}=    Evaluate JavaScript    article.card >> nth=0 >> .poster    (el) => Math.round(el.getBoundingClientRect().width / el.getBoundingClientRect().height * 100) / 100
    Should Be True    1.3 <= ${ratio} <= 1.36    The poster should be 4:3, got ${ratio}
    ${heights}=    Evaluate JavaScript    ${None}    () => new Set([...document.querySelectorAll(".cards")].slice(0, 1).flatMap((c) => [...c.querySelectorAll(".card .poster")].map((p) => Math.round(p.getBoundingClientRect().height)))).size
    Should Be Equal As Integers    ${heights}    1    Posters in one row of cards should all be the same height

C-07 Default poster shows the artist's initials, and the song only once
    [Tags]    poster
    Open Guest Page    /
    ${n}=    Get Element Count    article.card .poster.drawn
    Skip If    ${n} == 0    Every listed workshop has an uploaded poster.
    ${card}=    Set Variable    article.card:has(.poster.drawn) >> nth=0
    ${init}=    Get Text    ${card} >> .pinit
    Should Match Regexp    ${init}    ^[A-Z0-9]{1,2}$
    Get Element Count    ${card} >> .pmark    ==    0
    # The song is in the poster's bottom-left title, not printed again across the drawing.
    Get Element Count    ${card} >> .psong    ==    0
    Get Element Count    ${card} >> .song    ==    1
    Get Element Count    ${card} >> .cbody .song    ==    0

C-08 Uploaded poster opens full size
    [Tags]    poster
    Open Guest Page    /
    # Live listings only: sample listings use the bundled pictures in /sample-artists.
    ${n}=    Get Element Count    ${REAL_CARD}:has(.poster.hasimg)
    Skip If    ${n} == 0    No live workshop has an uploaded poster yet.
    ${card}=    Set Variable    ${REAL_CARD}:has(.poster.hasimg) >> nth=0
    Get Attribute    ${card} >> img.pimg    src    contains    /storage/v1/object/public/workshop-media/
    Click    ${card} >> button.pzoom
    Wait For Elements State    dialog.lightbox    visible
    Get Element Count    dialog.lightbox img    ==    1
    Click    dialog.lightbox .lightbox-x
    Wait For Elements State    dialog.lightbox    detached

C-09 Artist's Instagram handle links to their profile
    [Tags]    poster
    Open Guest Page    /
    ${n}=    Get Element Count    article.card a.handle
    Skip If    ${n} == 0    No workshop has the artist's Instagram yet.
    ${a}=    Set Variable    article.card a.handle >> nth=0
    ${text}=    Get Text    ${a}
    Should Match Regexp    ${text}    ^@[A-Za-z0-9._]{1,30}$
    ${handle}=    Evaluate    """${text}"""[1:]
    Get Attribute    ${a}    href    ==    https://www.instagram.com/${handle}/
    Get Attribute    ${a}    target    ==    _blank
    Get Attribute    ${a}    rel    contains    noopener

C-10 No Watch button on a live workshop without a video
    [Tags]    video
    Open Guest Page    /
    ${n}=    Get Element Count    ${REAL_CARD}\[data-video="none"]
    Skip If    ${n} == 0    Every live workshop has a video.
    Get Element Count    ${REAL_CARD}\[data-video="none"] >> button.watch    ==    0

C-11 YouTube plays inside the card
    [Tags]    video
    Open Guest Page    /
    ${n}=    Get Element Count    article.card[data-video="youtube"]
    Skip If    ${n} == 0    No workshop has a YouTube video yet.
    ${card}=    Set Variable    article.card[data-video="youtube"] >> nth=0
    Click    ${card} >> button.watch
    Wait For Elements State    ${card} >> .video.yt iframe    visible
    Get Attribute    ${card} >> .video.yt iframe    src    starts    https://www.youtube-nocookie.com/embed/
    Get Attribute    ${card} >> .video.yt iframe    allow    contains    autoplay
    ${ratio}=    Evaluate JavaScript    ${card} >> .video.yt iframe    (el) => el.getBoundingClientRect().width / el.getBoundingClientRect().height
    Should Be True    ${ratio} > 1.7 or ${ratio} < 0.6    Player should be 16:9 (or 9:16 for Shorts), got ${ratio}
    Click    ${card} >> button[aria-label="Close video"]
    Wait For Elements State    ${card} >> .video    detached

C-12 Uploaded video plays inside the card, with sound or a working sound button
    [Documentation]    The Watch tap lets the clip start with sound. If the browser still starts it muted,
    ...                "Tap for sound" turns the sound on and then disappears.
    [Tags]    video
    Open Guest Page    /
    ${n}=    Get Element Count    ${REAL_CARD}\[data-video="file"]
    Skip If    ${n} == 0    No workshop has an uploaded video yet.
    # Held by its id: the "Sample" tag is on the poster, which the video replaces once it opens.
    ${id}=    Get Attribute    ${REAL_CARD}\[data-video="file"] >> nth=0    data-id
    ${card}=    Set Variable    article.card[data-id="${id}"]
    Click    ${card} >> button.watch
    Wait For Elements State    ${card} >> .video.file video    visible
    Get Attribute    ${card} >> .video video    playsinline    ==    ${EMPTY}
    Sleep    1.5s
    Get Property    ${card} >> .video video    paused    ==    ${False}
    ${nosound}=    Get Element Count    ${card} >> .vnote
    ${button}=    Get Element Count    ${card} >> button.vsound
    IF    ${nosound} == 0 and ${button} > 0
        Click    ${card} >> button.vsound
        Get Property    ${card} >> .video video    muted    ==    ${False}
        Wait For Elements State    ${card} >> button.vsound    detached
    ELSE IF    ${nosound} == 0
        Get Property    ${card} >> .video video    muted    ==    ${False}
    END
    Click    ${card} >> button[aria-label="Close video"]

C-13 Instagram reel has an Open in Instagram link
    [Tags]    video
    Open Guest Page    /
    ${n}=    Get Element Count    article.card[data-video="instagram"]
    Skip If    ${n} == 0    No workshop has an Instagram reel yet.
    ${card}=    Set Variable    article.card[data-video="instagram"] >> nth=0
    Click    ${card} >> button.watch
    Wait For Elements State    ${card} >> .video.ig iframe    attached
    Get Attribute    ${card} >> a.vopen    href    starts    https://www.instagram.com/
    Get Attribute    ${card} >> a.vopen    target    ==    _blank
    Get Text    ${card} >> a.vopen    contains    Open in Instagram

C-14 Only one video plays at a time
    [Tags]    video
    Open Guest Page    /
    ${n}=    Get Element Count    article.card:not([data-video="none"])
    Skip If    ${n} < 2    Fewer than two workshops have a video.
    Click    article.card:not([data-video="none"]) >> nth=0 >> button.watch
    Click    article.card:not([data-video="none"]) >> nth=1 >> button.watch
    Get Element Count    article.card .video    ==    1

C-15 Sample clip says it has no sound
    [Documentation]    The bundled sample clip has no audio track, so instead of a sound button that does
    ...                nothing, the card says so.
    [Tags]    video
    Open Guest Page    /
    ${n}=    Get Element Count    ${SAMPLE_CARD}\[data-video="file"]
    Skip If    ${n} == 0    No sample listing with the bundled clip is up.
    # Held by its id: the "Sample" tag is on the poster, which the video replaces once it opens.
    ${id}=    Get Attribute    ${SAMPLE_CARD}\[data-video="file"] >> nth=0    data-id
    ${card}=    Set Variable    article.card[data-id="${id}"]
    Click    ${card} >> button.watch
    Wait For Elements State    ${card} >> .vnote    visible    timeout=10s
    Get Text    ${card} >> .vnote    ==    No sound in this clip
    Get Element Count    ${card} >> button.vsound    ==    0
    Click    ${card} >> button[aria-label="Close video"]

C-16 A class that has started but not ended can still be booked
    [Documentation]    Bookings stay open until the class ends. The sample listings always include one on now.
    [Tags]    status
    Open Guest Page    /
    ${n}=    Get Element Count    article.card:has(button.book:text-is("Join now"))
    Skip If    ${n} == 0    No class is on right now.
    ${card}=    Set Variable    article.card:has(button.book:text-is("Join now")) >> nth=0
    Get Element States    ${card} >> button.book    contains    enabled
    Click    ${card} >> button.book
    Wait For Elements State    dialog.sheet    visible
    Click    dialog.sheet button[aria-label="Close"]
    Wait For Elements State    dialog.sheet    detached

C-17 A class that has ended says so until midnight
    [Tags]    status
    Open Guest Page    /
    ${n}=    Get Element Count    article.card:has(.book:text-is("Ended"))
    Skip If    ${n} == 0    No class has ended today.
    ${card}=    Set Variable    article.card:has(.book:text-is("Ended")) >> nth=0
    Get Attribute    ${card} >> .book    aria-disabled    ==    true
    Get Element Count    ${card} >> button.book    ==    0
    # The note row stays (it keeps every card the same height) but is empty: no "Walk-ins?" link.
    Get Text    ${card} >> .fullnote    ==    ${EMPTY}

C-06 Share opens a link to the workshop's own page
    [Documentation]    Reads only: opens the share window, then the shared page and its preview picture.
    Open Guest Page    /
    Click    article.card >> nth=0 >> button.sharebtn
    ${link}=    Get Property    dialog.sharesheet input    value
    Should Contain    ${link}    /w/
    ${path}=    Evaluate    "/w/" + $link.split("/w/")[1]
    Open Guest Page    ${path}
    Get Element Count    article.card    ==    1
    # The header must not cover the card: its Share button has to be clickable here too.
    Click    article.card >> button.sharebtn
    Get Element Count    dialog.sharesheet    ==    1
    ${image}=    Get Attribute    meta[property="og:image"]    content
    Should Contain    ${image}    ${path}/card.jpg
