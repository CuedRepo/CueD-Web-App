*** Settings ***
Documentation       Phase 1 security checks against the live database with the public anon key (reads only).
...                 Pass the project's public values (the same ones the website ships to every browser):
...                 --variable SUPABASE_URL:https://xxxx.supabase.co --variable SUPABASE_ANON_KEY:eyJ...
...                 Every private table must refuse anon; only public artist columns may be read.
Resource            ../resources/cued.resource
Suite Setup         Open cueD Browser
Test Setup          Skip If    '${SUPABASE_URL}' == '' or '${SUPABASE_ANON_KEY}' == ''    Pass SUPABASE_URL and SUPABASE_ANON_KEY (public values) to run these checks.
Test Tags           security


*** Variables ***
${SUPABASE_URL}         ${EMPTY}
${SUPABASE_ANON_KEY}    ${EMPTY}


*** Keywords ***
Anon Get
    [Arguments]    ${path}
    &{headers}=    Create Dictionary    apikey=${SUPABASE_ANON_KEY}    Authorization=Bearer ${SUPABASE_ANON_KEY}
    ${res}=    Http    ${SUPABASE_URL}/rest/v1/${path}    method=GET    headers=${headers}
    RETURN    ${res}

Anon Post
    [Arguments]    ${path}    ${body}
    &{headers}=    Create Dictionary    apikey=${SUPABASE_ANON_KEY}    Authorization=Bearer ${SUPABASE_ANON_KEY}    Content-Type=application/json
    ${res}=    Http    ${SUPABASE_URL}/rest/v1/${path}    method=POST    body=${body}    headers=${headers}
    RETURN    ${res}

Anon Gets Nothing
    [Arguments]    ${path}
    ${res}=    Anon Get    ${path}
    ${rows}=    Evaluate    isinstance($res['body'], list) and len($res['body']) > 0
    Should Be True    ${res}[status] >= 400 or not ${rows}    Anon could read ${path}: status ${res}[status], body ${res}[body]


*** Test Cases ***
SEC-01 Anon can't read any private Phase 1 table
    Open Guest Page    /
    FOR    ${table}    IN    artist_contacts    artist_applications    artist_requests    studio_halls    hall_hours    hall_blocks    artist_codes_retired
        Anon Gets Nothing    ${table}?select=*&limit=1
    END

SEC-02 Anon reads only the public artist columns
    Open Guest Page    /
    ${ok}=    Anon Get    choreographers?select=id,code,name,instagram,photo_url,status&limit=1
    Should Be Equal As Integers    ${ok}[status]    200
    FOR    ${col}    IN    user_id    created_by_studio    bio
        ${res}=    Anon Get    choreographers?select=${col}&limit=1
        Should Be True    ${res}[status] >= 400    Anon could read choreographers.${col}
    END

SEC-03 Anon can't call the private functions
    Open Guest Page    /
    ${uuid}=    Set Variable    00000000-0000-0000-0000-000000000000
    FOR    ${fn}    ${body}    IN
    ...    hall_busy    {"hall_ids": [], "from_ts": "2030-01-01T00:00:00Z", "to_ts": "2030-01-02T00:00:00Z"}
    ...    artist_workshop_money    {}
    ...    artist_workshop_attendees    {"p_workshop": "${uuid}"}
    ...    send_artist_request    {"p_hall": "${uuid}", "p_starts_at": "2030-01-01T10:00:00Z", "p_duration": 60, "p_song": null, "p_price": null, "p_max_slots": null, "p_note": null}
    ...    approve_artist_application    {"app_id": "${uuid}"}
    ...    merge_artists    {"p_keep": "${uuid}", "p_drop": "${uuid}"}
        ${res}=    Anon Post    rpc/${fn}    ${body}
        Should Be True    ${res}[status] >= 400    Anon could call ${fn}: status ${res}[status]
    END

SEC-04 Signed-out callers get 401 from artist and studio endpoints
    Open Guest Page    /
    FOR    ${path}    IN    /api/v1/artist/overview    /api/v1/artist/requests    /api/v1/venues    /api/v1/studio/requests    /api/v1/studio/halls    /api/v1/artists?q=a
        ${res}=    Http    ${BASE_URL}${path}
        Should Be True    ${res}[status] in (401, 403)    ${path} answered ${res}[status] when signed out
    END
