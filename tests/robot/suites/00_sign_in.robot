*** Settings ***
Documentation       A-01, A-02 and A-09 with you at the keyboard. Google sign-in can't be automated
...                 (Google blocks robots), so the browser opens the sign-in page and waits while you sign in.
...                 Each session is then saved to tests/robot/.auth/ (never committed), and the signed-in
...                 tests reuse it, so you only do this once in a while.
...
...                 Run with:  run.bat signin   (Windows)   or   ./run.sh signin   (Mac)
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Tags           manual


*** Test Cases ***
A-01/A-02 Dancer signs in with Google and the session is saved
    [Documentation]    Use a normal dancer Google account (not the admin one) if you have one.
    ...                If you only have the admin account, skip this one: the admin session is used
    ...                for the My details tests as well.
    Open Guest Page    /login
    Wait For Manual Sign In    /me
    ...    In the browser: tap "Continue with Google" and pick a DANCER account. (Admin accounts land on /admin and this case times out.)
    Get Element States    .dashhead h1    contains    visible
    Get Attribute    nav.pills a.navcta    aria-label    ==    My profile
    Create Directory    ${AUTH_DIR}
    ${tmp}=    Save Storage State
    Copy File    ${tmp}    ${DANCER_STATE}
    Log To Console    >>> Dancer session saved to ${DANCER_STATE}

A-09 Site admin signs in and the session is saved
    Open Guest Page    /login?as=admin
    Get Text    .panel h1    ==    Site admin
    Wait For Manual Sign In    /admin
    ...    In the browser: type the admin email and password and tap "Sign in as admin".
    Get Text    nav.pills a.navcta    ==    Admin
    Get Element Count    h1:has-text("Platform")    >    0
    Create Directory    ${AUTH_DIR}
    ${tmp}=    Save Storage State
    Copy File    ${tmp}    ${ADMIN_STATE}
    Log To Console    >>> Admin session saved to ${ADMIN_STATE}
