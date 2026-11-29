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

D-03 Dancer accounts show with email
    [Documentation]    Reported bug 2 (fixed in PR #4, needs migration 0010).
    [Tags]    signed-in
    [Teardown]    Keep Session Fresh    ${ADMIN_STATE}
    Open Signed In Page    ${ADMIN_STATE}    /admin
    Scroll To Element    id=dancers
    Get Text    id=dancers >> h2    ==    Dancer accounts
    ${note}=    Get Text    id=dancers >> span
    Should Not Contain    ${note}    run migration 0010    Migration 0010 hasn't been run in Supabase yet
    ${table}=    Set Variable    #dancers + .tablewrap
    Get Text    ${table} >> thead    contains    Email
    ${rows}=    Get Element Count    ${table} >> tbody tr:has(a[href^="mailto:"])
    Should Be True    ${rows} >= 1    No dancer account shows an email

D-04 Hide and show a listing
    [Tags]    pending    writes
    Pending    Hides a live listing for a minute. Run by hand.
