*** Settings ***
Documentation       Sign in: A-03 to A-10. Google sign-in itself is in 00_sign_in.robot (you sign in by hand).
...                 Nothing here creates an account or sends an email or SMS.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Tags           sign-in


*** Test Cases ***
A-00 Sign-in page shows every option
    [Tags]    guest
    Open Guest Page    /login
    Get Element States    button:has-text("Continue with Google")    contains    visible
    Get Element States    [role="tab"]:has-text("Dancer")    contains    visible
    Get Element States    [role="tab"]:has-text("Studio")    contains    visible
    Get Element States    input[name="to"][type="email"]    contains    visible
    Get Element States    a[href="/login?as=admin"]    contains    visible

A-03 Apple sign-in
    [Tags]    pending
    Pending    Apple sign-in isn't set up in Supabase yet (needs a paid Apple developer account).

A-04 Email code
    [Tags]    pending    email
    Pending    Needs custom SMTP (Resend) in Supabase so the 6-digit code reaches real inboxes.

A-05 Phone code
    [Tags]    pending    sms
    Pending    Needs an SMS provider (MSG91, Twilio...) in Supabase and DLT registration; then turn it on in Admin → Sign-in options.

A-05b Phone sign-in follows the admin switch
    [Documentation]    Off: even a direct link to the phone form shows the email form, with no Phone tab.
    ...                On: a 5-digit number is refused before any SMS is sent.
    [Tags]    guest
    Open Guest Page    /login?kind=phone
    ${phone_on}=    Get Element Count    [role="tab"]:has-text("Phone")
    IF    ${phone_on} == 0
        Get Element Count    input[name="to"][type="tel"]    ==    0
        Get Element States    input[name="to"][type="email"]    contains    visible
    ELSE
        Fill Text    input[name="to"]    12345
        Click    button:has-text("Send code")
        Wait For Page
        Get Text    p.err[role="alert"]    ==    Enter a 10-digit Indian mobile number.
    END

A-06 Studio login with a wrong password
    [Tags]    guest    studio
    Open Guest Page    /login?as=studio
    Fill Text    input[name="username"] >> nth=0    Robot Test Studio
    Fill Text    input[name="password"]    wrong-password-123
    Click    button:has-text("Sign in to studio")
    Wait For Page
    Get Url    contains    /login
    Get Text    p.err[role="alert"]    ==    That studio name and password don't match.

A-07 Studio login with the right password
    [Tags]    studio
    Skip If    '${STUDIO_USER}' == ''    Pass --variable STUDIO_USER:"<studio name>" --variable STUDIO_PASS:"<password>" to run this.
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Get Text    nav.pills a.navcta    ==    My studio
    Get Element Count    h2:text-is("Registrations")    ==    1
    Get Element Count    h2:text-is("Workshops")    ==    1

A-08 Studio forgot password
    [Tags]    pending    email
    Pending    Sends a real reset email; needs Resend/SMTP set up. Run by hand.

A-09a Admin sign-in is email and password only
    [Tags]    guest    admin
    Open Guest Page    /login?as=admin
    Get Element Count    button:has-text("Continue with Google")    ==    0
    Get Element Count    button:has-text("Send code")    ==    0
    Fill Text    input[name="email"] >> nth=0    nobody@example.com
    Fill Text    input[name="password"]    wrong-password-123
    Click    button:has-text("Sign in as admin")
    Wait For Page
    Get Url    contains    /login
    Get Text    p.err[role="alert"]    ==    That admin email and password don't match.

A-09b Admin session opens /admin
    [Tags]    signed-in    admin
    [Teardown]    Keep Session Fresh    ${ADMIN_STATE}
    Open Signed In Page    ${ADMIN_STATE}    /admin
    Get Url    contains    /admin
    Get Text    nav.pills a.navcta    ==    Admin

A-10 Already signed in skips the sign-in page
    [Tags]    signed-in
    [Setup]    Pick Dancer Session
    [Teardown]    Keep Session Fresh    ${ME_STATE}
    Open Signed In Page    ${ME_STATE}    /login
    ${url}=    Get Url
    Should Match Regexp    ${url}    /(me|admin|studio)    Signed-in visitors should be sent past /login
