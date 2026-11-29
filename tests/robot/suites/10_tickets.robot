*** Settings ***
Documentation       Tickets: K-01 to K-05. Guest cases only read the sample ticket, so nothing is changed.
...                 Real check-ins need a real (free or test) booking and stay pending.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Tags           tickets


*** Test Cases ***
K-01 Sample ticket page for a guest
    [Tags]    guest
    Open Guest Page    /t/SAMPLE2345
    Get Text    .ticket-code    ==    SAMPLE2345
    Get Text    .ticket-body    contains    Sample ticket
    Get Element Count    .ticket-staff    ==    0
    ${ok}=    Evaluate JavaScript    .ticket-qr    (img) => img.complete && img.naturalWidth > 0
    Should Be True    ${ok}    The QR image should load

K-02 QR image is a PNG of the ticket link
    [Tags]    guest
    Open Guest Page    /
    ${r}=    Evaluate JavaScript    ${None}
    ...    async () => { const r = await fetch('/t/SAMPLE2345/qr.png'); return r.status + ' ' + r.headers.get('content-type'); }
    Should Be Equal    ${r}    200 image/png

K-03 Unknown or badly formed ticket codes are not found
    [Tags]    guest
    Open Guest Page    /
    ${r}=    Evaluate JavaScript    ${None}
    ...    async () => { const a = await fetch('/t/ZZZZZZZZZZ'); const b = await fetch('/t/not-a-code'); return a.status + ' ' + b.status; }
    Should Be Equal    ${r}    404 404

K-04 Ticket pages are hidden from search engines
    [Tags]    guest
    Open Guest Page    /t/SAMPLE2345
    Get Attribute    meta[name="robots"]    content    contains    noindex

K-05 Studio checks a dancer in, twice, and another studio can't
    [Tags]    pending    writes
    Pending    Needs a real free/test booking. By hand: open the ticket link as the right studio and tap Check in, then again (should say "Already checked in at ..."), then open it as another studio (no Check in button; the API says not_your_studio).
