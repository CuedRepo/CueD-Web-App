*** Settings ***
Documentation       Booking: B-01 to B-08. Bookings are only ever made on sample listings, which the site
...                 confirms on screen without saving or charging anything. Real-workshop and payment
...                 cases stay pending until Razorpay is set up.
Resource            ../resources/cued.resource
Suite Setup         Run Keywords    Open cueD Browser    AND    Pick Dancer Session
Test Tags           booking


*** Test Cases ***
B-01 Sample listing booking
    [Tags]    guest
    Open Guest Page    /
    Open Booking Sheet On Sample
    Fill Text    dialog.sheet input[name="name"]    ${T_NAME}
    Fill Text    dialog.sheet input[name="age"]    ${T_AGE}
    Fill Text    dialog.sheet input[name="phone"]    ${T_PHONE}
    Fill Text    dialog.sheet input[name="email"]    ${T_EMAIL}
    Check Checkbox    dialog.sheet input[name="accept_policy"]
    Click    dialog.sheet button[type="submit"]
    Get Text    dialog.sheet .done h3    contains    You're in
    Get Text    dialog.sheet .done p    ==    Sample listing: nothing was booked or charged.
    Get Text    dialog.sheet .miniticket .mono-code    ==    SAMPLE2345
    Get Text    dialog.sheet .miniticket small    contains    Sample ticket
    Click    dialog.sheet .done button:has-text("Done")
    Wait For Elements State    dialog.sheet    detached

B-02 Form checks bad input
    [Tags]    guest
    Open Guest Page    /
    Open Booking Sheet On Sample
    Fill Text    dialog.sheet input[name="name"]    ${T_NAME}
    Fill Text    dialog.sheet input[name="age"]    3
    Fill Text    dialog.sheet input[name="phone"]    12345
    Fill Text    dialog.sheet input[name="email"]    not-an-email
    Click    dialog.sheet button[type="submit"]
    # The browser blocks the submit: the form is still there and each bad field is flagged
    Get Element States    dialog.sheet form    contains    visible
    ${ok}=    Evaluate JavaScript    dialog.sheet input[name="age"]    (el) => el.validity.valid
    Should Not Be True    ${ok}    The age field should be flagged as invalid
    ${ok}=    Evaluate JavaScript    dialog.sheet input[name="phone"]    (el) => el.validity.valid
    Should Not Be True    ${ok}    The phone field should be flagged as invalid
    ${ok}=    Evaluate JavaScript    dialog.sheet input[name="email"]    (el) => el.validity.valid
    Should Not Be True    ${ok}    The email field should be flagged as invalid
    Get Element Count    dialog.sheet .done    ==    0

B-03 Price and convenience fee add up
    [Tags]    guest
    Open Guest Page    /
    Require Sample Card With Book Button
    ${card}=    Set Variable    ${SAMPLE_CARD}:has(button.book):not(:has(.price:text-is("Free"))) >> nth=0
    ${n}=    Get Element Count    ${SAMPLE_CARD}:has(button.book):not(:has(.price:text-is("Free")))
    Skip If    ${n} == 0    Only free sample listings are up.
    ${price_text}=    Get Text    ${card} >> .price
    ${price}=    Rupees    ${price_text}
    Click    ${card} >> button.book
    Wait For Elements State    dialog.sheet    visible
    ${fee}=    Evaluate    math.ceil(${price} * 2.5 / 100)    modules=math
    ${total}=    Evaluate    ${price} + ${fee}
    ${w}=    Get Text    dialog.sheet .paysum div >> nth=0 >> dd
    ${f}=    Get Text    dialog.sheet .paysum div >> nth=1 >> dd
    ${t}=    Get Text    dialog.sheet .paysum .tot dd
    ${w}=    Rupees    ${w}
    ${f}=    Rupees    ${f}
    ${t}=    Rupees    ${t}
    Should Be Equal As Integers    ${w}    ${price}    Workshop line should match the card price
    Should Be Equal As Integers    ${f}    ${fee}    Convenience fee should be 2.5% rounded up
    Should Be Equal As Integers    ${t}    ${total}    Total should be price + fee
    ${btn}=    Get Text    dialog.sheet button[type="submit"]
    ${btn}=    Rupees    ${btn}
    Should Be Equal As Integers    ${btn}    ${total}    The button should show the total

B-04 Close the sheet with x and Esc
    [Tags]    guest
    Open Guest Page    /
    Open Booking Sheet On Sample
    Click    dialog.sheet .sheet-x
    Wait For Elements State    dialog.sheet    detached
    Click    ${SAMPLE_CARD}:has(button.book) >> nth=0 >> button.book
    Wait For Elements State    dialog.sheet    visible
    Keyboard Key    press    Escape
    Wait For Elements State    dialog.sheet    detached
    # Page is still usable
    Fill Text    id=q    a
    Fill Text    id=q    ${EMPTY}

B-04b Close the sheet by tapping outside on a phone
    [Documentation]    Known issue: the sheet ignores taps outside it (found by this test on 29 Nov).
    [Tags]    guest    phone    known-issue
    Open Guest Page    /    viewport=${PHONE}
    Open Booking Sheet On Sample
    ${box}=    Get BoundingBox    dialog.sheet
    IF    ${box}[y] < 40
        Skip    On this screen size the sheet fills the top of the screen, so there is no outside to tap.
    END
    Mouse Button    click    187    10
    Wait For Elements State    dialog.sheet    detached    timeout=3s

B-05 Signed-in details fill in
    [Tags]    signed-in
    [Teardown]    Keep Session Fresh    ${ME_STATE}
    Open Signed In Page    ${ME_STATE}    /
    Open Booking Sheet On Sample
    Get Text    dialog.sheet .fine    contains    Booking as you.
    Get Property    dialog.sheet input[name="email"]    value    !=    ${EMPTY}
    ${name}=    Get Property    dialog.sheet input[name="name"]    value
    Log    Name filled in: ${name}
    Click    dialog.sheet .sheet-x

B-09 Refund policy must be ticked before paying
    [Tags]    guest    policy
    Open Guest Page    /
    Open Booking Sheet On Sample
    Get Text    dialog.sheet .policy b    contains    refund policy
    ${text}=    Get Text    dialog.sheet .policy p
    Should Not Be Empty    ${text}    The studio's refund policy should be shown above the pay button
    Get Text    dialog.sheet label.agree    contains    I agree to
    Get Element States    dialog.sheet button[type="submit"]    contains    disabled
    Check Checkbox    dialog.sheet input[name="accept_policy"]
    Get Element States    dialog.sheet button[type="submit"]    contains    enabled
    Uncheck Checkbox    dialog.sheet input[name="accept_policy"]
    Get Element States    dialog.sheet button[type="submit"]    contains    disabled
    Click    dialog.sheet .sheet-x

B-10 The API refuses a booking without the policy tick
    [Documentation]    Refused before anything is saved, so this is safe on the live site.
    [Tags]    guest    policy
    Open Guest Page    /
    ${r}=    Evaluate JavaScript    ${None}
    ...    async () => { const r = await fetch('/api/v1/bookings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ workshop_id: 'sample-check', name: 'Robot Test', phone: '9876543210', email: 'robot@example.com', age: 22 }) }); const j = await r.json(); return r.status + ' ' + (j.error ? j.error.code : ''); }
    Should Be Equal    ${r}    400 policy_not_accepted

B-11 Coupon box on a sample listing
    [Documentation]    Only checks a made-up code, which the server refuses before anything is saved.
    [Tags]    guest    coupons
    Open Guest Page    /
    Open Booking Sheet On Sample
    ${paid}=    Get Element Count    dialog.sheet .paysum
    Skip If    ${paid} == 0    This sample listing is free, so there's no code box.
    Click    dialog.sheet button.linkbtn:has-text("Have a code?")
    Fill Text    dialog.sheet .codebox input    NOSUCHCODE1
    Click    dialog.sheet .codebox button:has-text("Apply")
    Get Text    dialog.sheet .codebox .err    contains    doesn't exist
    Get Element Count    dialog.sheet .paysum .disc    ==    0
    Click    dialog.sheet .sheet-x

B-12 The API refuses an unknown coupon
    [Tags]    guest    coupons
    Open Guest Page    /
    ${r}=    Evaluate JavaScript    ${None}
    ...    async () => { const r = await fetch('/api/v1/coupons/validate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'NOSUCHCODE1', items: ['00000000-0000-0000-0000-000000000000'] }) }); const j = await r.json(); return r.status + ' ' + (j.error ? j.error.code : ''); }
    Should Match Regexp    ${r}    ^(400 coupon_not_found|404 not_bookable)$

B-06 Real workshop before payments are on
    [Tags]    pending
    Pending    Would write a booking for a real workshop to the live database. Run by hand on a test workshop you hide afterwards.

B-07 Paid booking end to end
    [Tags]    pending    payments
    Pending    Needs Razorpay keys and a studio payout ID (Razorpay test mode first).

B-08 Cancelled payment
    [Tags]    pending    payments
    Pending    Needs Razorpay keys and a studio payout ID.

B-10 Paid workshops at studios without payouts show Book (test bookings on)
    [Documentation]    With ALLOW_TEST_BOOKINGS=true on the site, no workshop says "Opens soon": every one shows Book,
    ...                Full or Started.
    [Tags]    guest    test-bookings
    Open Guest Page    /
    ${n}=    Get Element Count    ${REAL_CARD}:has(.price:not(:text-is("Free")))
    Skip If    ${n} == 0    No paid real workshop is listed right now.
    Get Element Count    ${REAL_CARD} >> .book.soon    ==    0    A workshop still says Opens soon: is ALLOW_TEST_BOOKINGS=true set on this site?
    Get Element Count    ${REAL_CARD}:has(.price:not(:text-is("Free"))):has(button.book)    >    0

B-11 Paid booking without payouts completes with "Confirm your spot"
    [Documentation]    Saves a real test booking (status test, no money taken), so it only runs with
    ...                --variable WRITE_TESTS:True, on a preview or test database.
    [Tags]    guest    test-bookings    writes
    Skip If    not ${WRITE_TESTS}    Saves a real booking. Run with --variable WRITE_TESTS:True on a preview site.
    Open Guest Page    /
    ${card}=    Set Variable    ${REAL_CARD}:has(button.book):not(:has(.price:text-is("Free"))) >> nth=0
    ${n}=    Get Element Count    ${REAL_CARD}:has(button.book):not(:has(.price:text-is("Free")))
    Skip If    ${n} == 0    No bookable paid real workshop is listed right now.
    Click    ${card} >> button.book
    Wait For Elements State    dialog.sheet    visible
    ${stamp}=    Get Time    epoch
    ${phone}=    Evaluate    "98" + str(${stamp})[-8:]
    Fill Text    dialog.sheet input[name="name"]    ${T_NAME}
    Fill Text    dialog.sheet input[name="age"]    ${T_AGE}
    Fill Text    dialog.sheet input[name="phone"]    ${phone}
    Fill Text    dialog.sheet input[name="email"]    robot.${stamp}@example.com
    Check Checkbox    dialog.sheet input[name="accept_policy"]
    Click    dialog.sheet button[type="submit"]
    Get Text    dialog.sheet h3.formhead    ==    Confirm your spot
    Get Text    dialog.sheet .testnote    contains    nothing is charged now
    ${page}=    Get Text    dialog.sheet
    Should Not Contain    ${page}    Test mode
    Click    dialog.sheet button:has-text("Confirm booking")
    Get Text    dialog.sheet .done h3    contains    You're in
    Get Element Count    dialog.sheet .miniticket    ==    1
