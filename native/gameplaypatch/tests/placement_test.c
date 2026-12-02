#define DirectInput8Create RotkTestDirectInput8Create
#define DllCanUnloadNow RotkTestDllCanUnloadNow
#define DllGetClassObject RotkTestDllGetClassObject
#define DllRegisterServer RotkTestDllRegisterServer
#define DllUnregisterServer RotkTestDllUnregisterServer
#define GetdfDIJoystick RotkTestGetdfDIJoystick
#define DllMain RotkTestDllMain
#include <windows.h>
static ULONGLONG test_now = 10000;
static ULONGLONG test_clock(void) { return test_now; }
#define GetTickCount64 test_clock
#include "../dinput8_proxy.c"
#undef NDEBUG
#include <assert.h>

static BYTE *image, manager[0x2100], game[0x39000], holder[0x60], camera[0x50], context[0x800], ui[0x100];
static BYTE *player[1], *preview[1], physics[8], ground[8];
static placement_vec feet = {10.0f, 0.0f, 20.0f, 1.0f}, tint;
static unsigned int view = PLACEMENT_THIRD_PERSON, preferred = PLACEMENT_THIRD_PERSON, updates, transforms;

static placement_vec model[2] = {{-1.0f, 0.0f, -0.25f, 1.0f}, {1.0f, 2.0f, 0.25f, 1.0f}};
static placement_vec found, slant;
static void *found_on;
static float slope;
static unsigned int traces;
static BOOL game_traces;
static BYTE *operand_target(unsigned int i);

/* The ground rises by `slope` per metre along x from x = 10. */
static void *native_trace(void *world, const placement_vec *from, const placement_vec *to, uint32_t mask,
                          uint32_t layers, void *ignore, placement_vec *hit, placement_vec *normal, void *a, void *b) {
    float dx = to->x - from->x, dy = to->y - from->y, t;
    assert(world == physics && mask == 7 && layers == 9 && ignore == player && !a && !b);
    assert(!((uintptr_t)hit & 15) && !((uintptr_t)normal & 15) && !((uintptr_t)from & 15) && !((uintptr_t)to & 15));
    ++traces;
    t = (slope * (from->x - 10.0f) - from->y) / (dy - slope * dx);
    if (!(t >= 0.0f && t <= 1.0f)) return NULL;
    *hit = (placement_vec){from->x + t * dx, from->y + t * dy, from->z + t * (to->z - from->z), 1.0f};
    *normal = (placement_vec){-slope, 1.0f, 0.0f, 0.0f};
    return ground;
}
/* The game's own trace, straight down in front of the player. */
static void *game_trace(void) {
    static const placement_vec from = {10.0f, 5.0f, 25.0f, 1.0f}, to = {10.0f, -5.0f, 25.0f, 1.0f};
    return ((placement_trace_fn)(uintptr_t)operand_target(2))(physics, &from, &to, 7, 9, player, &found, &slant, NULL, NULL);
}
/* The game's overlap queries: the collider carries the groups they test. */
static BYTE collider[0x80];
static uint32_t static_objects = 0x4, queried[2], query_mask;
static void native_query(BYTE *c) { assert(c == collider); query_mask = *(uint32_t *)(c + 0x5c); }
static uint32_t game_query(unsigned int i) {
    *(uint32_t *)(collider + 0x5c) = 0x650305feU;
    ((void (*)(BYTE *))(uintptr_t)operand_target(i))(collider);
    return query_mask;
}
static void native_update(BYTE *m, unsigned int elapsed) {
    assert(m == manager && elapsed == 16);
    ++updates;
    if (game_traces) {
        found_on = game_trace();
        queried[0] = game_query(4);
        queried[1] = game_query(5);
    }
}
static const void *native_position(BYTE *p) { assert(p == (BYTE *)player); return &feet; }
static void native_bounds(BYTE *p, placement_vec *box) {
    assert(p == (BYTE *)preview);
    box[0] = model[0];
    box[1] = model[1];
}
static void native_transform(BYTE *p, float *pose, float *turn) {
    assert(p == (BYTE *)preview && pose == (float *)(manager + 0x2060) && turn == pose + 4);
    ++transforms;
}
static void native_ghost(BYTE *shifted) { assert(shifted + 0x2088 == manager + 0x2048); tint = *placement_colour; }
static unsigned int native_view_type(BYTE *g) { assert(g == game); return view; }
static unsigned int native_select(BYTE *g) { assert(g == game); return preferred; }
static BOOLEAN window_captures;
static BOOLEAN native_capture(BYTE *u) { assert(u == ui); return window_captures; }
static void native_set(BYTE *g, unsigned int type) { assert(g == game); view = type; }
static BYTE client[0xf700];
static unsigned int places, placed_slot;
static BOOLEAN native_place(BYTE *m, void *weapon, const uint32_t *slot) {
    assert(m == manager && !weapon);
    ++places;
    placed_slot = *slot;
    return manager[0x2044];
}
static LRESULT CALLBACK native_window(HWND w, UINT m, WPARAM wp, LPARAM lp) {
    (void)w; (void)m; (void)wp; (void)lp; return 77;
}

static void forward(BYTE *where, const void *target) { stance_jump(where, target); }
static BYTE *operand_target(unsigned int i) {
    const placement_operand *o = &placement_operands[i];
    int32_t operand;
    memcpy(&operand, image + o->rva + o->length - 4, 4);
    return image + o->rva + o->length + operand;
}
static BOOL stock(unsigned int i) {
    const placement_operand *o = &placement_operands[i];
    return memcmp(image + o->rva, o->stock, o->length) == 0;
}
static void look(float x, float y, float z) {
    *(placement_vec *)(camera + 0x30) = (placement_vec){x, y, z, 0.0f};
}
static void frame(void) { ((void (*)(BYTE *, unsigned int))(uintptr_t)operand_target(0))(manager, 16); }
static BOOL close_to(float a, float b) { return fabsf(a - b) < 0.001f; }

int main(void) {
    float *turn = (float *)(manager + 0x2070);
    unsigned int i;
    image = VirtualAlloc((void *)UINT64_C(0x140000000), 0x4800000, MEM_RESERVE | MEM_COMMIT, PAGE_EXECUTE_READWRITE);
    assert(image == (void *)UINT64_C(0x140000000));
    for (i = 0; i < ARRAYSIZE(placement_operands); ++i)
        memcpy(image + placement_operands[i].rva, placement_operands[i].stock, placement_operands[i].length);
    memcpy(image + PLACEMENT_UPDATE_RVA, placement_update_guard, sizeof(placement_update_guard));
    memcpy(image + PLACEMENT_GHOST_RVA, placement_ghost_guard, sizeof(placement_ghost_guard));
    memcpy(image + PLACEMENT_VIEW_TYPE_RVA, placement_view_type_guard, sizeof(placement_view_type_guard));
    memcpy(image + 0xee0f20, reboot_selector_guard, sizeof(reboot_selector_guard));
    memcpy(image + PLACEMENT_UI_CAPTURE_RVA, placement_ui_capture_guard, sizeof(placement_ui_capture_guard));
    memcpy(image + 0xf71710, reboot_setter_guard, sizeof(reboot_setter_guard));
    memcpy(image + PLACEMENT_PLACE_RVA, placement_place_guard, sizeof(placement_place_guard));

    /* One guard missing: nothing is rewritten. */
    placement_install(image);
    assert(!placement_enabled && stock(0) && stock(1) && stock(2) && stock(3) && stock(4) && stock(5));
    memcpy(image + PLACEMENT_TRANSFORM_RVA, placement_transform_guard, sizeof(placement_transform_guard));
    placement_install(image);
    assert(placement_enabled && !stock(0) && !stock(1) && !stock(2) && !stock(3) && !stock(4) && !stock(5));
    assert(operand_target(4) == operand_target(5));
    assert(operand_target(1) == (BYTE *)placement_reach && *placement_reach == 1.0f);
    assert(operand_target(3) == (BYTE *)placement_colour && !((uintptr_t)placement_colour & 15));
    assert(!memcmp(placement_colour, &placement_blue, sizeof(placement_blue)));

    /* The game: camera, player and preview read through their virtual tables. */
    forward(image + PLACEMENT_UPDATE_RVA, native_update);
    forward(image + PLACEMENT_TRANSFORM_RVA, native_transform);
    forward(image + PLACEMENT_GHOST_RVA, native_ghost);
    forward(image + PLACEMENT_TRACE_RVA, native_trace);
    forward(image + PLACEMENT_VIEW_TYPE_RVA, native_view_type);
    forward(image + 0xee0f20, native_select);
    forward(image + 0xf71710, native_set);
    forward(image + PLACEMENT_UI_CAPTURE_RVA, native_capture);
    forward(image + PLACEMENT_PLACE_RVA, native_place);
    forward(image + PLACEMENT_QUERY_RVA, native_query);
    *(uint32_t **)(image + PLACEMENT_STATIC_OBJECT_RVA) = &static_objects;
    *(BYTE **)(image + 0x476df38) = client;
    *(uint32_t *)(client + 0xf690) = 7;
    forward(image + 0x2000, native_position);
    forward(image + 0x2100, native_bounds);
    *(BYTE **)(image + 0x3700000 + 0x190) = image + 0x2000;
    *(BYTE **)(image + 0x3701000 + 0x168) = image + 0x2100;
    player[0] = image + 0x3700000;
    preview[0] = image + 0x3701000;
    *(BYTE **)(image + 0x476dc08) = game;
    *(BYTE **)(game + 0x384d8) = ui;
    *(BYTE **)(image + 0x476e748) = holder;
    *(BYTE **)(holder + 0x50) = camera;
    *(BYTE **)(image + 0x476d290) = context;
    *(BYTE **)(context + 0x780) = (BYTE *)player;
    *(placement_vec *)(camera + 0x40) = (placement_vec){10.0f, 1.6f, 20.0f, 1.0f};
    placement_window_stock = native_window;

    /* No preview: the reach follows the aim, nothing else moves. */
    look(0.0f, 0.0f, 1.0f);
    frame();
    assert(updates == 1 && *placement_reach == PLACEMENT_MAX_METERS && !transforms && view == PLACEMENT_THIRD_PERSON);
    look(0.0f, -0.5f, 0.8660254f);
    frame();
    assert(close_to(*placement_reach, 2.7713f));
    assert(placement_window(NULL, WM_MOUSEWHEEL, MAKEWPARAM(0, WHEEL_DELTA), 0) == 77);

    /* Preview shown: its half width leaves the reach, it is tinted by its
     * validity and the view is first person once the inventory has closed. */
    *(int *)(manager + 0x2040) = 108;
    *(BYTE **)(manager + 0x2048) = (BYTE *)preview;
    manager[0x2044] = 1;
    window_captures = TRUE;
    frame();
    assert(close_to(*placement_reach, 1.7713f) && transforms == 1 && close_to(turn[0], 0.0f));
    assert(tint.y == 1.0f && tint.x == 0.0f && !memcmp(placement_colour, &placement_blue, sizeof(placement_blue)));
    assert(view == PLACEMENT_THIRD_PERSON);
    /* A click on the window over the preview is the window's. */
    assert(!placement_mouse(RI_MOUSE_LEFT_BUTTON_DOWN));
    window_captures = FALSE;
    frame();
    assert(view == PLACEMENT_THIRD_PERSON);
    test_now += PLACEMENT_UI_SETTLE_MS;
    frame();
    assert(view == PLACEMENT_FIRST_PERSON && transforms == 3);
    /* The view toggle cannot leave first person while it is shown. */
    view = PLACEMENT_THIRD_PERSON;
    frame();
    assert(view == PLACEMENT_FIRST_PERSON && transforms == 4);

    /* The left button places it once, with the loadout slot in hand, and
     * never reaches the game; other buttons and moves do. */
    assert(placement_mouse(RI_MOUSE_LEFT_BUTTON_DOWN) && !places);
    frame();
    assert(places == 1 && placed_slot == 7);
    assert(placement_mouse(RI_MOUSE_LEFT_BUTTON_UP) && !placement_mouse(RI_MOUSE_RIGHT_BUTTON_DOWN));
    assert(!placement_mouse(0));
    frame();
    assert(places == 1);

    /* The wheel turns the preview and stays out of the game; the camera no
     * longer turns it. */
    assert(placement_window(NULL, WM_MOUSEWHEEL, MAKEWPARAM(0, 2 * WHEEL_DELTA), 0) == 0);
    manager[0x2044] = 0;
    look(1.0f, 0.0f, 0.0f);
    frame();
    assert(close_to(turn[0], -2.0f * PLACEMENT_TURN_RADIANS) && tint.x == 1.0f && tint.y == 0.0f);
    look(0.0f, -1.0f, 0.0f);
    frame();
    assert(*placement_reach == PLACEMENT_MIN_METERS);

    /* Preview gone: the preferred view returns, the wheel is the game's. */
    *(BYTE **)(manager + 0x2048) = NULL;
    frame();
    assert(view == PLACEMENT_THIRD_PERSON && transforms == 8 && !placement_mouse(RI_MOUSE_LEFT_BUTTON_DOWN));
    test_now += PLACEMENT_SHOWN_MS;
    assert(placement_window(NULL, WM_MOUSEWHEEL, MAKEWPARAM(0, WHEEL_DELTA), 0) == 77);
    preferred = PLACEMENT_FIRST_PERSON;
    *(BYTE **)(manager + 0x2048) = (BYTE *)preview;
    frame();
    *(BYTE **)(manager + 0x2048) = NULL;
    frame();
    assert(view == PLACEMENT_FIRST_PERSON);

    /* Other previews keep the game's trace and queries. */
    *(BYTE **)(manager + 0x2048) = (BYTE *)preview;
    game_traces = TRUE;
    frame();
    assert(traces == 1 && found_on == ground && close_to(found.x, 10.0f) && close_to(found.z, 25.0f));
    assert(queried[0] == 0x650305feU && queried[1] == 0x650305feU);

    /* A foundation: the camera ray finds its centre 32 m ahead, where the
     * ground rises along x, and the floor stands level on its highest corner. */
    *(int *)(manager + 0x2040) = PLACEMENT_FOUNDATION;
    model[0] = (placement_vec){-7.6f, -2.25f, -7.69f, 1.0f};
    model[1] = (placement_vec){7.92f, 2.16f, 7.68f, 1.0f};
    slope = 0.1f;
    look(0.0f, -0.05f, 0.99875f);
    traces = 0;
    frame();
    assert(traces == 5 && found_on == ground && slant.x == 0.0f && slant.y == 1.0f);
    assert(close_to(found.x, 10.0f) && close_to(found.z, 20.0f + 32.0f * 0.99875f) && close_to(found.y, 0.782f));
    /* Its queries leave out the rocks and props of the map. */
    assert(queried[0] == 0x650305faU && queried[1] == 0x650305faU);
    /* The wheel turns the corners with the preview: a quarter turn. */
    assert(placement_window(NULL, WM_MOUSEWHEEL, MAKEWPARAM(0, (WORD)(SHORT)-1885), 0) == 0);
    frame();
    assert(close_to(found.y, 0.758f) && slant.y == 1.0f);
    /* Ground under every corner, but 3 m from the highest to the lowest: the
     * stilts, 2.25 m below the floor, do not reach it. Refused. */
    slope = 0.2f;
    frame();
    assert(found_on == ground && slant.y == -1.0f && close_to(found.y, 1.516f));
    /* A corner out of the model's height: refused where the camera aims. */
    slope = 0.5f;
    frame();
    assert(found_on == ground && slant.y == -1.0f && close_to(found.y, 0.0f));
    /* Nothing within fifty metres. */
    look(0.0f, 0.5f, 0.8660254f);
    frame();
    assert(!found_on);
    /* Outside the game's update the trace and queries are the game's. */
    traces = 0;
    assert(game_trace() == ground && traces == 1 && close_to(found.z, 25.0f));
    assert(game_query(4) == 0x650305feU && game_query(5) == 0x650305feU);
    game_traces = FALSE;

    assert(placement_restore() && !placement_enabled && stock(0) && stock(1) && stock(2) && stock(3) && stock(4) &&
           stock(5));
    puts("Placement: aim, wheel, click, tint, view, foundations and guarded operands passed.");
    return 0;
}
