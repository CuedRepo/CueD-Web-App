*** Settings ***
Documentation       Studio halls (part B). Needs a studio login:
...                 --variable STUDIO_USER:"Vins Dance Co" --variable STUDIO_PASS:"..."
...                 H-01 only reads. H-02 adds a test hall, sets weekend hours, blocks Saturday and checks the preview,
...                 then removes the hall again: it runs only with --variable WRITE_TESTS:True.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Setup          Skip If    '${STUDIO_USER}' == ''    Pass --variable STUDIO_USER:... --variable STUDIO_PASS:... to run the hall tests.
Test Tags           studio    halls


*** Variables ***
${HALL}             TEST Robot Hall
${CARD}             details.hallcard:has(.hallname b:text-is("TEST Robot Hall"))


*** Test Cases ***
H-01 Halls tab is there
    [Documentation]    Reads only.
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/dashboard/halls
    Wait For Page
    Get Text    .dashtabs a[aria-current="page"]    ==    Halls
    Get Text    id=halls    contains    Halls
    No Sideways Scroll

H-02 Weekend hours, a blocked Saturday, and the preview skips it
    [Documentation]    Adds "TEST Robot Hall", opens it Sat and Sun 10 AM to 8 PM, blocks the Saturday in the next 7 days,
    ...                checks the preview shows no free time that Saturday but 10 AM – 8 PM on Sunday, then removes the hall.
    [Tags]    writes
    Skip If    not ${WRITE_TESTS}    Adds a hall to the studio. Run with --variable WRITE_TESTS:True.
    Sign In As Studio    ${STUDIO_USER}    ${STUDIO_PASS}
    Go To    ${BASE_URL}/dashboard/halls
    Wait For Page
    ${open}=    Get Element Count    details[open]:has(#new-hall-name)
    IF    ${open} == 0    Click    summary:has-text("+ Add a hall")
    Fill Text    id=new-hall-name    ${HALL}
    Fill Text    id=new-hall-cap    30
    Click    button:has-text("Add hall")
    Wait For Condition    Url    contains    saved=added
    Wait For Elements State    ${CARD}[open]    visible
    # Weekend hours: unticking Closed adds 10 AM – 8 PM.
    Uncheck Checkbox    ${CARD} fieldset.hoursrow:has(abbr:text-is("Sat")) .hoursclosed input
    Uncheck Checkbox    ${CARD} fieldset.hoursrow:has(abbr:text-is("Sun")) .hoursclosed input
    Get Selected Options    ${CARD} fieldset.hoursrow:has(abbr:text-is("Sat")) select >> nth=0    value    ==    10:00
    Get Selected Options    ${CARD} fieldset.hoursrow:has(abbr:text-is("Sat")) select >> nth=1    value    ==    20:00
    Click    ${CARD} button:has-text("Save hours")
    Wait For Condition    Url    contains    saved=hours
    # The Saturday within the next 7 days (Bengaluru), as YYYY-MM-DD.
    ${sat}=    Evaluate JavaScript    ${None}
    ...    () => { const ist = new Date(Date.now() + 330 * 60000); const add = (6 - ist.getUTCDay() + 7) % 7; return new Date(ist.getTime() + add * 86400000).toISOString().slice(0, 10); }
    Fill Text    ${CARD} .blockform input[name="date"]    ${sat}
    Fill Text    ${CARD} .blockform input[name="reason"]    Robot test block
    Click    ${CARD} button:has-text("Block this time")
    Wait For Condition    Url    contains    saved=blocked
    Get Text    ${CARD} .blocklist    contains    whole day
    Get Text    ${CARD} .freestrip li:has(b:text-matches("^Sat"))    contains    No free time
    ${sun}=    Get Text    ${CARD} .freestrip li:has(b:text-matches("^Sun"))
    # Sunday is free 10 AM – 8 PM, unless it's today and already under way.
    Should Match Regexp    ${sun}    (10 AM – 8 PM free|PM – 8 PM free|No free time)
    [Teardown]    Remove Test Hall


*** Keywords ***
Remove Test Hall
    ${n}=    Get Element Count    ${CARD}
    IF    ${n} > 0
        ${open}=    Get Element Count    ${CARD}[open]
        IF    ${open} == 0    Click    ${CARD} > summary
        Check Checkbox    ${CARD} form:has(button:has-text("Remove hall")) input[name="confirm"]
        Click    ${CARD} button:has-text("Remove hall")
        Wait For Condition    Url    contains    saved=removed
    END
