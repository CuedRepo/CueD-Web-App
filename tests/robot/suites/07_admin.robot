*** Settings ***
Documentation       Site admin: D-01 to D-04. Uses the admin session saved by 00_sign_in.robot. Reads only.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Tags           admin


*** Test Cases ***
D-01 Signed out visitors can't open /admin
    [Tags]    guest
    Open Guest Page    /admin
    Get Url    contains    /login

D-01b Dancers can't open /admin
    [Tags]    signed-in
    [Teardown]    Keep Session Fresh    ${DANCER_STATE}
    Open Signed In Page    ${DANCER_STATE}    /admin
    ${url}=    Get Url
    Should Not Match Regexp    ${url}    /admin(\\?|$)    A dancer reached /admin
    Should Contain    ${url}    /me

D-01c Admin reaches /admin
    [Tags]    signed-in
    [Teardown]    Keep Session Fresh    ${ADMIN_STATE}
    Open Signed In Page    ${ADMIN_STATE}    /admin
    Get Url    contains    /admin
    Get Element Count    h1:has-text("Platform")    >    0
    Get Element States    button:text-is("Sign out")    contains    visible
    Get Element States    button:text-is("Sign out of all devices")    contains    visible

D-02 Overview numbers show
    [Documentation]    Checks every tile shows a value. Comparing them with the database stays a manual check.
    [Tags]    signed-in
    [Teardown]    Keep Session Fresh    ${ADMIN_STATE}
    Open Signed In Page    ${ADMIN_STATE}    /admin
    ${n}=    Get Element Count    .tiles .tile
    Should Be True    ${n} >= 4    Expected the overview tiles
    FOR    ${i}    IN RANGE    ${n}
        Get Text    .tiles .tile >> nth=${i} >> b    !=    ${EMPTY}
    END

D-03 User accounts show with email
    [Documentation]    Reported bug 2 (fixed in PR #4, needs migration 0010).
    [Tags]    signed-in
    [Teardown]    Keep Session Fresh    ${ADMIN_STATE}
    Open Signed In Page    ${ADMIN_STATE}    /admin?tab=users
    Scroll To Element    id=dancers
    Get Text    id=dancers >> h2    ==    User accounts
    ${note}=    Get Text    id=dancers >> span
    Should Not Contain    ${note}    run migration 0010    Migration 0010 hasn't been run in Supabase yet
    # A leading "#" starts a comment in Robot, so it has to be escaped.
    ${table}=    Set Variable    \#dancers + .tablewrap
    Get Text    ${table} >> thead    matches    (?i)email    # headers are shown in capitals by CSS
    ${rows}=    Get Element Count    ${table} >> tbody tr:has(a[href^="mailto:"])
    Should Be True    ${rows} >= 1    No dancer account shows an email

D-03b Admin sections are tabs
    [Documentation]    Each section is its own tab; old one-page links like /admin#coupons open that tab.
    [Tags]    signed-in
    [Teardown]    Keep Session Fresh    ${ADMIN_STATE}
    Open Signed In Page    ${ADMIN_STATE}    /admin
    Get Element Count    nav.dashtabs [role="tab"]    ==    10
    Get Attribute    nav.dashtabs a:text-is("Overview")    aria-current    ==    page
    Get Element Count    id=coupons    ==    0
    Open Signed In Page    ${ADMIN_STATE}    /admin#coupons
    Wait For Elements State    id=coupons    visible
    Get Url    contains    tab=coupons

D-04 Hide and show a listing
    [Tags]    pending    writes
    Pending    Hides a live listing for a minute. Run by hand.

D-05 Admin sees every studio's coupons
    [Documentation]    Reads only.
    [Tags]    signed-in    coupons
    [Teardown]    Keep Session Fresh    ${ADMIN_STATE}
    Open Signed In Page    ${ADMIN_STATE}    /admin?tab=coupons
    Get Text    id=coupons    contains    Coupons
    Get Element Count    form:has(select[name="studio_id"]) input[name="code"]    ==    1
