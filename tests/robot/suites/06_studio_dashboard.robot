*** Settings ***
Documentation       Studio dashboard: S-01 to S-06. Needs a studio login passed on the command line:
...                 --variable STUDIO_USER:"Vins Dance Co" --variable STUDIO_PASS:"..."
...                 (and STUDIO2_USER / STUDIO2_PASS for S-01). Cases that would change live listings or
...                 the studio's password are pending, so this suite only reads.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Setup          Skip If    '${STUDIO_USER}' == ''    Pass --variable STUDIO_USER:... --variable STUDIO_PASS:... to run the studio tests.
Test Tags           studio


*** Test Cases ***
S-01 Each studio sees only its own data
    Skip If    '${STUDIO2_USER}' == ''    Also pass STUDIO2_USER and STUDIO2_PASS (a second studio) for this case.
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    ${a}=    Get Text    main
    Sign In As Studio    ${STUDIO2_USER}    ${STUDIO2_PASS}
    ${b}=    Get Text    main
    Should Not Contain    ${b}    ${STUDIO_USER}    The second studio's dashboard mentions the first studio
    Should Not Contain    ${a}    ${STUDIO2_USER}    The first studio's dashboard mentions the second studio

S-02 Add a workshop
    [Tags]    pending    writes
    Pending    Would publish a real listing on the live site. Run by hand and hide it in /admin afterwards.

S-03 Update spots filled
    [Tags]    pending    writes
    Pending    Changes a live listing's numbers. Run by hand.

S-04 Studio details
    [Tags]    pending    writes
    Pending    Changes the studio's public details. Run by hand.

S-05 Change password
    [Tags]    pending    writes
    Pending    Changes the studio's real password. Run by hand.

S-07 Refund policy settings with live preview
    [Documentation]    Only changes the picker on screen to check the preview. Nothing is saved.
    [Tags]    policy
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/studio
    Wait For Page
    Get Text    id=policy    contains    Refund policy
    Select Options By    id=policy-preset    value    24h_full
    Get Text    form:has(#policy-preset) .policy p    contains    24 hours before the workshop
    Select Options By    id=policy-preset    value    custom
    Wait For Elements State    id=policy-text    visible
    Fill Text    id=policy-text    Robot preview text, not saved.
    Get Text    form:has(#policy-preset) .policy p    ==    Robot preview text, not saved.

S-08 Save a refund policy
    [Tags]    pending    writes    policy
    Pending    Changes the studio's live policy. Run by hand: pick "Full refund up to 24 hours before", save, then check a booking sheet shows that text.

S-09 Studio profile fields and teachers editor are there
    [Documentation]    Reads only. Saving is S-10, by hand.
    [Tags]    profile
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/studio
    Wait For Page
    FOR    ${field}    IN    about    phone    whatsapp    hours    google_maps_url    google_rating    google_review_count    cover_image_url
        Get Element Count    form input[name="${field}"], form textarea[name="${field}"]    ==    1
    END
    Get Element Count    form input[name="facilities"]    ==    12
    Get Text    id=teachers    contains    Teachers
    Get Element Count    form:has(button:has-text("+ Add teacher")) input[name="name"]    ==    1

S-10 Save profile and teachers
    [Tags]    pending    writes    profile
    Pending    Changes the studio's live page. Run by hand: fill About, WhatsApp, rating and facilities, add two teachers, move one up, then check the public page.

S-11 Check-in section is there
    [Documentation]    Reads only.
    [Tags]    tickets
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/dashboard/check-in
    Wait For Page
    Get Text    id=checkin    contains    Check-in
    Get Text    main    contains    Your phone's own camera opens the dancer's ticket

S-19 Scan QR button, and typing a code when there's no camera
    [Documentation]    The camera is blocked in this browser on purpose, so the scanner offers the code box.
    ...                Checking a real dancer in needs a test booking's code: pass --variable TEST_TICKET:ABCDEFGH23
    ...                (a confirmed free or test booking at this studio, on a workshop starting within 4 hours).
    [Tags]    tickets    scan
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/dashboard/check-in
    Wait For Page
    ${n}=    Get Element Count    button.scanbtn
    Skip If    ${n} == 0    This studio has no workshops in the last week.
    Get Text    button.scanbtn    ==    Scan QR
    Evaluate JavaScript    ${None}    () => Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: () => Promise.reject(Object.assign(new Error("blocked"), { name: "NotAllowedError" })) } })
    Click    button.scanbtn
    Wait For Elements State    .scanner .scan-help    visible
    Get Text    .scanner .scan-help    contains    Camera is blocked
    Fill Text    id=scan-code    hello
    Click    .scan-manual button[type="submit"]
    Get Text    .scan-result    ==    That isn't a cueD ticket
    IF    '${TEST_TICKET}' != ''
        Sleep    2.5s    Let the last result clear
        Fill Text    id=scan-code    ${TEST_TICKET}
        Click    .scan-manual button[type="submit"]
        Wait For Elements State    .scan-result    visible
        Get Text    .scan-result    matches    ^(.+ is checked in · [0-9]{1,2}:[0-9]{2} [ap]m|Already checked in at .+)
        Click    .scanner .scan-x
        Wait For Elements State    .scanner    detached
        Go To    ${BASE_URL}/dashboard/check-in?q=${TEST_TICKET}
        Get Text    main table    contains    In ·
    ELSE
        Click    .scanner .scan-x
        Wait For Elements State    .scanner    detached
    END

S-20 Registrations has a Scan shortcut
    [Tags]    tickets    scan
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/dashboard/registrations
    Wait For Page
    ${n}=    Get Element Count    a.btn:text-is("Scan")
    Skip If    ${n} == 0    This studio has no workshops in the last 30 days.
    Get Attribute    a.btn:text-is("Scan")    href    matches    ^/dashboard/check-in\\?w=.+&scan=1$

S-21 Photos section on My studio
    [Documentation]    Reads only. Uploading, moving and removing photos is by hand (it changes the public page).
    [Tags]    gallery
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/studio
    Wait For Page
    Get Text    id=photos    contains    Photos
    Get Text    id=photos    contains    Up to 12 photos
    Get Text    .galleryedit .galcount    matches    ^([0-9]|1[0-2]) / 12$
    Get Attribute    .galleryedit input[type="file"]    multiple    ==    ${EMPTY}
    Get Attribute    .galleryedit input[type="file"]    accept    ==    image/jpeg,image/png,image/webp
    Get Element Count    .galleryedit button:has-text("+ Add photos")    ==    1

S-12 Coupons section is there
    [Documentation]    Reads only. Creating, pausing and using a code is S-13, by hand.
    [Tags]    coupons
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/dashboard/coupons
    Wait For Page
    Get Text    id=coupons    contains    Coupons
    Get Element Count    form input[name="code"]    ==    1
    Get Element Count    form select[name="kind"]    ==    1

S-13 Create, use, pause a code
    [Tags]    pending    writes    coupons
    Pending    By hand: create TEST20 (20% off, max ₹150), book a test workshop with it (₹150 off, fee on the rest), try it again with the same email after confirming (refused), pause it (refused as paused).

S-14 Dashboard tabs
    [Documentation]    Reads only. Each tab is its own page with a sticky tab bar; the current tab is marked.
    [Tags]    tabs
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/dashboard
    Wait For Page
    Get Element Count    nav.dashtabs a[role="tab"]    ==    5
    Get Text    nav.dashtabs a[aria-current="page"]    ==    Overview
    Get Element Count    main table    ==    0    The Overview tab is charts and tiles only
    FOR    ${path}    ${label}    IN    /dashboard/workshops    Workshops    /dashboard/registrations    Registrations    /dashboard/check-in    Check-in    /dashboard/coupons    Coupons
        Click    nav.dashtabs a[href="${path}"]
        Wait For Condition    Url    contains    ${path}
        Get Text    nav.dashtabs a[aria-current="page"]    ==    ${label}
    END

S-15 Overview for one workshop
    [Tags]    tabs
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/dashboard
    Wait For Page
    ${n}=    Get Element Count    select#ov-w option
    Skip If    ${n} < 2    This studio has no workshops in the last 30 days.
    ${id}=    Get Attribute    select#ov-w option >> nth=1    value
    Select Options By    select#ov-w    value    ${id}
    Click    form.wsfilter button[type="submit"]
    Wait For Condition    Url    contains    w=${id}
    Get Text    main .tiles    contains    registrations
    Get Text    main .tiles    contains    pay at studio
    Get Text    main .charts    contains    Registrations over time
    Get Text    main .charts    contains    Spots filled
    Get Text    main .charts    contains    Where bookings came from
    Click    a:has-text("View registrations →")
    Wait For Condition    Url    contains    /dashboard/registrations?w=${id}

S-16 Registrations page for one workshop
    [Tags]    tabs
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/dashboard/workshops
    Wait For Page
    ${n}=    Get Element Count    a:has-text("View registrations (")
    Skip If    ${n} == 0    This studio has no workshops listed.
    Click    a:has-text("View registrations (") >> nth=0
    Wait For Condition    Url    contains    /dashboard/registrations?w=
    Get Element Count    select#rg-w    ==    1
    Get Attribute    a:has-text("Download CSV")    href    matches    ^/api/v1/studio/workshops/.+/attendees\?format=csv$
    ${rows}=    Get Element Count    .regtable tbody tr
    IF    ${rows} > 0
        Set Viewport Size    375    812
        Get Element States    .regtable    contains    hidden
        Get Element States    .regcards li >> nth=0    contains    visible
        No Sideways Scroll
    END

S-18 Earnings split chart and default split
    [Documentation]    Reads only: the donut is on Overview and the default split form is on Workshops. Saving is by hand.
    [Tags]    tabs    earnings
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/dashboard
    Wait For Page
    Get Text    main .charts    contains    Earnings split · artist
    Get Text    main .charts    contains    Artist earnings
    ${empty}=    Get Element Count    main .chart:has-text("Earnings split") .chart-empty
    IF    ${empty} == 0
        Get Text    main .chart:has-text("Earnings split") .split-legend    contains    Artist
        Get Text    main .chart:has-text("Earnings split") .split-legend    contains    Studio
    END
    Go To    ${BASE_URL}/dashboard/workshops
    Wait For Page
    Get Text    id=split    contains    Earnings split
    ${v}=    Get Property    id=artist_share_percent    value
    Should Match Regexp    ${v}    ^([0-9]|[1-9][0-9]|100)$
    Get Text    main table    contains    Split: artist

S-17 Old dashboard links land on the right tab
    [Tags]    tabs
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    FOR    ${anchor}    ${path}    IN    checkin    /dashboard/check-in    workshops    /dashboard/workshops    coupons    /dashboard/coupons
        Go To    ${BASE_URL}/dashboard?x=1#${anchor}
        Wait For Condition    Url    contains    ${path}?x=1
    END

S-06 Studio stays signed in, then signs out
    [Documentation]    Sign out ends every session of this studio login, so it only runs with "run.bat signout".
    [Tags]    signout
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Sleep    60s    Stay on the dashboard for a minute (the old sign-out bug fired here)
    Reload
    Wait For Page
    Get Url    contains    /studio
    Get Text    nav.pills a.navcta    ==    My studio
    Click    button:text-is("Sign out")
    Wait For Page
    Get Text    nav.pills a.navcta    ==    Sign in
