*** Settings ***
Documentation       My details: M-01 to M-07. Uses the session saved by 00_sign_in.robot (dancer, or admin if
...                 no dancer session was saved). Profile edits are put back the way they were.
...                 Sign out (M-03) is in 99_sign_out.robot because it ends the saved session.
Resource            ../resources/cued.resource
Suite Setup         Run Keywords    Open cueD Browser    AND    Pick Dancer Session
Test Teardown       Keep Session Fresh    ${ME_STATE}
Test Tags           signed-in    me


*** Test Cases ***
M-01 Save keeps you signed in
    [Documentation]    Reported bug 1 (fixed in PR #4): Save profile used to sign you out.
    Open Signed In Page    ${ME_STATE}    /me
    Sleep    5s    Wait on the page like a person would (the old bug fired here)
    Scroll By    ${None}    vertical=800
    Scroll By    ${None}    vertical=-800
    ${original}=    Get Property    id=full_name    value
    ${changed}=    Set Variable If    '''${original}''' == ''    ${T_NAME}    ${original} Test
    Fill Text    id=full_name    ${changed}
    Click    button:has-text("Save profile")
    Wait For Page
    Get Url    contains    /me
    Get Text    .sechead .ok    ==    Saved
    Get Property    id=full_name    value    ==    ${changed}
    Get Text    nav.pills a.navcta    !=    Sign in
    # Put the name back
    Fill Text    id=full_name    ${original}
    Click    button:has-text("Save profile")
    Wait For Page
    Get Property    id=full_name    value    ==    ${original}
    Reload
    Wait For Page
    Get Url    contains    /me

M-02 Open My details and navigate away, still signed in
    Open Signed In Page    ${ME_STATE}    /me
    Sleep    3s
    Click    nav.pills a[href="/"]
    Wait For Condition    Url    should end with    /
    Wait For Page
    Get Text    nav.pills a.navcta    !=    Sign in
    Click    nav.pills a.navcta
    # A client-side (Next.js Link) navigation has no page load to wait for, so wait for the URL itself.
    Wait For Condition    Url    matches    /(me|admin)    timeout=10s    message=Should still be signed in after moving around
    Wait For Page

M-04 Sign out of all devices
    [Tags]    pending    manual
    Pending    Needs two signed-in browsers and ends every saved session. Run by hand.

M-05 My workshops list
    Open Signed In Page    ${ME_STATE}    /me
    Get Text    h2:text-is("My workshops")    ==    My workshops
    Get Element Count    .tiles .tile    ==    3
    Get Text    .tiles .tile >> nth=0 >> span    ==    upcoming
    Get Text    .tiles .tile >> nth=1 >> span    ==    danced
    Get Text    .tiles .tile >> nth=2 >> span    ==    artists
    ${rows}=    Get Element Count    .tablewrap tbody tr
    Should Be True    ${rows} >= 1    The table should list bookings or say there are none

M-06 Connect Google
    [Tags]    pending
    Pending    Needs an account that signed in with an email code first (email codes need Resend set up).

M-07 Delete account asks you to type DELETE
    [Documentation]    Only the safe half: a wrong word is refused. Really deleting is never automated on the live site.
    Open Signed In Page    ${ME_STATE}    /me
    Fill Text    input[name="confirm"]    nope
    Click    button:has-text("Delete my account")
    Wait For Page
    Get Url    contains    /me
    Get Text    p.err[role="alert"]    ==    Type DELETE to confirm.
