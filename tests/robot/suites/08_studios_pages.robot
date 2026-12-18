*** Settings ***
Documentation       Studios pages: P-01 to P-03. Guest only, reads only.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Tags           guest    studios


*** Test Cases ***
P-01 Studios map and list
    Open Guest Page    /studios
    Wait For Elements State    .leaflet-container    visible
    Get Element Count    .leaflet-tile-loaded    >    0
    ${studios}=    Get Element Count    .scard
    Should Be True    ${studios} > 0    No studios listed
    ${name}=    Get Text    .scard >> nth=0 >> b
    Click    .scard >> nth=0 >> a:has(b)
    Wait For Condition    Url    contains    /studios/
    Wait For Page
    Get Text    .hero h1    ==    ${name}

P-01b Every studio has a pin on the map
    [Documentation]    Known issue in the plan: no studio has a map location yet.
    [Tags]    known-issue
    Open Guest Page    /studios
    Wait For Elements State    .leaflet-container    visible
    ${studios}=    Get Element Count    .scard
    ${pins}=    Get Element Count    .leaflet-marker-icon
    Should Be Equal As Integers    ${pins}    ${studios}    Studios without a map pin: ${studios} listed, ${pins} pins

P-02 Directions open Google Maps
    Open Guest Page    /studios
    ${n}=    Get Element Count    .scard a:has-text("Directions")
    FOR    ${i}    IN RANGE    ${n}
        Get Attribute    .scard a:has-text("Directions") >> nth=${i}    href    starts    https://www.google.com/maps/
    END
    ${name}=    Get Text    .scard >> nth=0 >> b
    Click    .scard >> nth=0 >> a:has-text("Directions")
    Switch Page    NEW
    Wait For Condition    Url    contains    google.
    Sleep    3s    Have a look at where Google Maps opened for ${name}

P-03 Unknown studio shows not found
    Open Guest Page    /
    ${status}=    Go To    ${BASE_URL}/studios/does-not-exist
    Should Be Equal As Integers    ${status}    404
    Get Text    body    contains    This page has left the stage

P-04 Studio page shows its refund policy
    [Tags]    policy
    Open Guest Page    /studios
    Click    .scard >> nth=0 >> a:has(b)
    Wait For Condition    Url    contains    /studios/
    Wait For Page
    Click    .policysect summary
    ${text}=    Get Text    .policysect .policy p
    Should Not Be Empty    ${text}    Every studio page should show a refund policy (the cueD default if the studio set none)

P-05 Studio page sections are never empty
    [Documentation]    Every section shown on a studio page has something in it; a studio with only a name shows just
    ...                its name, Directions, the refund policy and its workshops.
    [Tags]    profile
    Open Guest Page    /studios
    ${n}=    Get Element Count    .scard
    FOR    ${i}    IN RANGE    ${n}
        Open Guest Page    /studios
        Click    .scard >> nth=${i} >> a:has(b)
        Wait For Condition    Url    contains    /studios/
        Wait For Page
        Get Element Count    .actions a.act:has-text("Directions")    ==    1
        ${f}=    Get Element Count    .facs
        IF    ${f} > 0    Get Element Count    .facs li    >    0
        ${t}=    Get Element Count    .teachers
        IF    ${t} > 0    Get Element Count    .teachers li    >    0
        ${a}=    Get Element Count    .studioinfo .about
        IF    ${a} > 0
            ${text}=    Get Text    .studioinfo .about
            Should Not Be Empty    ${text}
        END
    END

P-06 WhatsApp button opens a prefilled chat
    [Tags]    profile
    Open Guest Page    /studios
    ${n}=    Get Element Count    .scard a.walink
    Skip If    ${n} == 0    No studio has a WhatsApp number yet.
    Click    .scard:has(a.walink) >> nth=0 >> a:has(b)
    Wait For Condition    Url    contains    /studios/
    Wait For Page
    ${href}=    Get Attribute    .actions a.act.wa    href
    Should Match Regexp    ${href}    ^https://wa\\.me/[0-9]{11,15}\\?text=Hi%20
    Should Contain    ${href}    found%20you%20on%20cueD
    Get Attribute    .actions a.act.wa    target    ==    _blank

P-07 Rating chip links to Google Maps
    [Tags]    profile
    Open Guest Page    /studios
    ${n}=    Get Element Count    .scard:has-text("★")
    Skip If    ${n} == 0    No studio has a Google rating yet.
    Click    .scard:has-text("★") >> nth=0 >> a:has(b)
    Wait For Condition    Url    contains    /studios/
    Wait For Page
    Get Text    .ratechip    matches    ^★ [1-5]\\.[0-9]


P-08 Search filters studios by name, area or address
    [Tags]    finder
    Open Guest Page    /studios
    Get Text    .hero h1    ==    Find your studio
    ${all}=    Get Element Count    \#all-studios .scard
    ${area}=    Get Text    \#all-studios .scard >> nth=0 >> span >> nth=1
    Fill Text    id=sq    zzzz-no-such-studio
    Get Element Count    \#all-studios .scard    ==    0
    Get Text    \#all-studios .empty    contains    No studio matches
    Fill Text    id=sq    ${EMPTY}
    Get Element Count    \#all-studios .scard    ==    ${all}
    ${name}=    Get Text    \#all-studios .scard >> nth=0 >> b
    Fill Text    id=sq    ${name}
    Get Text    \#all-studios .scard >> nth=0 >> b    ==    ${name}

P-09 All studios are A to Z, then the map, then near you
    [Tags]    finder
    Open Guest Page    /studios
    ${names}=    Evaluate JavaScript    ${None}    () => [...document.querySelectorAll("#all-studios .scard b")].map((b) => b.textContent)
    ${sorted}=    Evaluate    sorted(${names}, key=lambda s: s.lower())
    Should Be Equal    ${names}    ${sorted}    Studios should be listed A to Z
    ${order}=    Evaluate JavaScript    ${None}    () => { const all = document.getElementById("all-studios"), near = document.getElementById("near-you"), map = document.querySelector(".map"); return !!(all.compareDocumentPosition(near) & 4) && (!map || (!!(all.compareDocumentPosition(map) & 4) && !!(map.compareDocumentPosition(near) & 4))); }
    Should Be True    ${order}    Expected All studios, then the map, then Studios near you

P-10 The studio dropdown opens the studio's page
    [Tags]    finder
    # Only on /studios: home lists studios as chips instead ("All studios →"), so it has no dropdown.
    Open Guest Page    /
    Get Element Count    select#ws-studio-pick    ==    0
    Open Guest Page    /studios
    Get Text    select#studio-pick option >> nth=0    ==    All studios
    ${slug}=    Get Attribute    select#studio-pick option >> nth=1    value
    Select Options By    select#studio-pick    value    ${slug}
    Wait For Condition    Url    contains    /studios/${slug}
    Wait For Page
    Get Element Count    article.card, .empty    >    0

P-11 Near you never asks on load, and explains when location is off
    [Tags]    finder
    Open Guest Page    /studios
    Get Element Count    \#near-you .scard    ==    0
    # Location refused: stubbed in the page so no real permission prompt appears.
    Evaluate JavaScript    ${None}    () => Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: (ok, err) => err({ code: 1 }) } })
    Click    \#near-you button:has-text("Show studios near me")
    Get Text    \#near-you .err    ==    Location is off.
    # Location allowed: Koramangala.
    Evaluate JavaScript    ${None}    () => Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: (ok) => ok({ coords: { latitude: 12.9352, longitude: 77.6245 } }) } })
    Click    \#near-you button:has-text("Show studios near me")
    ${n}=    Get Element Count    \#near-you .scard
    Skip If    ${n} == 0    No studio has a map pin yet.
    Get Text    \#near-you .scard >> nth=0 >> .dist    matches    ^[0-9.]+ (m|km) away$

P-12 Studio gallery opens, steps through and closes
    [Documentation]    Reads only. Opens the first studio page that has a Gallery.
    [Tags]    gallery
    Open Guest Page    /studios
    ${slugs}=    Evaluate JavaScript    ${None}    () => [...new Set([...document.querySelectorAll("#all-studios .scard a[href^='/studios/']")].map((a) => a.getAttribute("href")))]
    ${found}=    Set Variable    ${False}
    FOR    ${href}    IN    @{slugs}
        Open Guest Page    ${href}
        ${n}=    Get Element Count    .galgrid button
        IF    ${n} > 0
            ${found}=    Set Variable    ${True}
            BREAK
        END
    END
    Skip If    not ${found}    No studio has gallery photos yet.
    Get Text    id=gal-h    ==    Gallery
    Get Attribute    .galgrid img >> nth=0    loading    ==    lazy
    ${n}=    Get Element Count    .galgrid button
    Click    .galgrid button >> nth=0
    Wait For Elements State    dialog.gallerybox    visible
    Get Text    dialog.gallerybox .galpos    ==    1 / ${n}
    IF    ${n} > 1
        Click    dialog.gallerybox .galnav.next
        Get Text    dialog.gallerybox .galpos    ==    2 / ${n}
        Keyboard Key    press    ArrowLeft
        Get Text    dialog.gallerybox .galpos    ==    1 / ${n}
        Click    dialog.gallerybox .galnav.prev
        Get Text    dialog.gallerybox .galpos    ==    ${n} / ${n}
    END
    Click    dialog.gallerybox .lightbox-x
    Wait For Elements State    dialog.gallerybox    detached
    ${focused}=    Evaluate JavaScript    ${None}    () => document.activeElement === document.querySelectorAll(".galgrid button")[0]
    Should Be True    ${focused}    Focus should return to the thumbnail
    Click    .galgrid button >> nth=0
    Wait For Elements State    dialog.gallerybox    visible
    Keyboard Key    press    Escape
    Wait For Elements State    dialog.gallerybox    detached
