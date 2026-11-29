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
    Get Text    body    contains    could not be found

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

