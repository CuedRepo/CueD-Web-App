*** Settings ***
Documentation       M-03 Sign out (and S-06 for studios, in 06_studio_dashboard.robot).
...                 Signing out ends the saved dancer session everywhere, so this only runs with
...                 "run.bat signout", and you sign in again with "run.bat signin" afterwards.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Tags           signout    signed-in


*** Test Cases ***
M-03 Sign out
    [Setup]    Pick Dancer Session
    Open Signed In Page    ${ME_STATE}    /me
    Click    button:text-is("Sign out")
    Wait For Page
    Get Url    should end with    /
    Get Text    nav.pills a.navcta    ==    Sign in
    Go To    ${BASE_URL}/me
    Wait For Page
    Get Url    contains    /login
    # The saved session is no longer valid
    Remove File    ${ME_STATE}
