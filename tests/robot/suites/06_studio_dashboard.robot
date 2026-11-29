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
