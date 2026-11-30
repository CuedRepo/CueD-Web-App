*** Settings ***
Documentation       Light/dark and devices: T-01 to T-04. Guest only, reads only.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Tags           guest    theme


*** Variables ***
@{PAGES}            /    /studios    /login    /login?as=studio    /studios/does-not-exist


*** Test Cases ***
T-01 Theme toggle flips and is remembered
    Open Guest Page    /    color=light
    Get Attribute    button.themebtn    aria-label    ==    Switch to dark mode
    Click    button.themebtn
    Get Attribute    html    data-theme    ==    dark
    Get Attribute    button.themebtn    aria-label    ==    Switch to light mode
    Reload
    Wait For Page
    Get Attribute    html    data-theme    ==    dark
    Click    nav.pills a[href="/studios"]
    Wait For Page
    Get Attribute    html    data-theme    ==    dark
    Click    button.themebtn
    Get Attribute    html    data-theme    ==    light

T-02 Follows the phone's dark or light setting
    Open Guest Page    /    color=dark
    Get Attribute    button.themebtn    aria-label    ==    Switch to light mode
    ${dark}=    Evaluate JavaScript    ${None}    () => getComputedStyle(document.body).backgroundColor
    Sleep    1s
    Open Guest Page    /    color=light
    Get Attribute    button.themebtn    aria-label    ==    Switch to dark mode
    ${light}=    Evaluate JavaScript    ${None}    () => getComputedStyle(document.body).backgroundColor
    Should Not Be Equal    ${dark}    ${light}    The page looks the same in dark and light

T-03 Phone layout has no sideways scrolling
    FOR    ${color}    IN    light    dark
        New Context    viewport=${PHONE}    colorScheme=${color}    isMobile=${True}    hasTouch=${True}
        New Page    ${BASE_URL}/
        Wait For Page
        FOR    ${path}    IN    @{PAGES}
            Go To    ${BASE_URL}${path}
            Wait For Page
            Run Keyword And Continue On Failure    No Sideways Scroll
        END
        Go To    ${BASE_URL}/
        Wait For Page
        ${has}=    Get Element Count    ${SAMPLE_CARD}:has(button.book)
        IF    ${has} > 0
            Click    ${SAMPLE_CARD}:has(button.book) >> nth=0 >> button.book
            Wait For Elements State    dialog.sheet    visible
            ${box}=    Get BoundingBox    dialog.sheet
            Run Keyword And Continue On Failure    Should Be True    ${box}[x] >= 0 and ${box}[x] + ${box}[width] <= 376    Booking sheet is wider than the phone screen
            Click    dialog.sheet .sheet-x
        END
        Close Context
    END

T-04 iPhone Safari plays the reel inline
    [Documentation]    Runs in WebKit (Safari's engine) with iPhone settings. A real iPhone is still worth a look.
    [Tags]    webkit
    New Browser    webkit    headless=${HEADLESS}    slowMo=${SLOWMO}
    ${iphone}=    Get Device    iPhone 13
    New Context    &{iphone}
    New Page    ${BASE_URL}/
    Wait For Page
    ${n}=    Get Element Count    article.card:not([data-video="none"])
    Skip If    ${n} == 0    No workshop has a video right now.
    ${card}=    Set Variable    article.card:not([data-video="none"]) >> nth=0
    Click    ${card} >> button.watch
    Wait For Elements State    ${card} >> .video    visible
    ${has_video}=    Get Element Count    ${card} >> .video video
    IF    ${has_video} > 0
        Get Attribute    ${card} >> .video video    playsinline    ==    ${EMPTY}
        Sleep    1.5s
        Get Property    ${card} >> .video video    paused    ==    ${False}
        ${fs}=    Evaluate JavaScript    ${None}    () => !!(document.fullscreenElement || document.webkitFullscreenElement)
        Should Not Be True    ${fs}    The reel went fullscreen
    END
    Click    ${card} >> button[aria-label="Close video"]
    Wait For Elements State    ${card} >> .video    detached
    Close Browser

T-05 Cursor follows light and dark mode
    [Documentation]    Light: the orange arrow. Dark: a white arrow. Both from the system setting and the theme toggle.
    Open Guest Page    /    color=light
    ${light}=    Evaluate JavaScript    ${None}    () => getComputedStyle(document.documentElement).cursor
    Should Contain    ${light}    FF4D2E    The light cursor should be the orange arrow
    Open Guest Page    /    color=dark
    ${dark}=    Evaluate JavaScript    ${None}    () => getComputedStyle(document.documentElement).cursor
    Should Not Be Equal    ${light}    ${dark}    The cursor should change in dark mode
    Should Contain    ${dark}    fill='white'
    # The theme toggle switches it too.
    Click    button.themebtn
    Get Attribute    html    data-theme    ==    light
    ${toggled}=    Evaluate JavaScript    ${None}    () => getComputedStyle(document.documentElement).cursor
    Should Be Equal    ${toggled}    ${light}
    # Text boxes keep the I-beam.
    ${q}=    Evaluate JavaScript    id=q    (el) => getComputedStyle(el).cursor
    Should Be Equal    ${q}    text
