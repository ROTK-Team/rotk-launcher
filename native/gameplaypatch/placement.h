/* Just Survive placement on the native deployable preview: the preview stands
 * where the camera aims, its near edge five metres away at most, the mouse
 * wheel turns it by 0.1 rad, it is green where it can be placed and red
 * elsewhere, the left button places it without swinging the weapon in hand,
 * and the view is first person while it is shown. A foundation follows Just
 * Survive's foundation mode instead: the camera ray picks its centre fifty
 * metres away at most, its floor stands level on the highest of its four
 * corners, its stilts must reach down to the lowest, and it may stand over
 * the rocks and props of the map but not in a building.
 * Owns six 32-bit operands, restored when the marker goes: the manager
 * update call at RVA 11E4AFB, the reach at 10B8C75, the ground trace call at
 * 10B8F0F, the ghost colour at 10BA14E and the overlap query calls at
 * 10B92A9 and 10B93B9. The update runs on the game thread, the wheel on the
 * window thread.
 */
#include <float.h>
#include <math.h>

#define PLACEMENT_UPDATE_RVA 0x010b7c10U
#define PLACEMENT_GHOST_RVA 0x010ba020U
#define PLACEMENT_TRANSFORM_RVA 0x025bdcc0U
#define PLACEMENT_TRACE_RVA 0x000cd0d3U
#define PLACEMENT_VIEW_TYPE_RVA 0x00ee0e90U
#define PLACEMENT_UI_CAPTURE_RVA 0x01c153b0U
#define PLACEMENT_PLACE_RVA 0x010b6e40U
#define PLACEMENT_QUERY_RVA 0x00024456U
/* The "StaticObject" collision group: rocks, wrecks and props of the map.
 * Buildings are in "Structure"; trees are in no group the preview tests. */
#define PLACEMENT_STATIC_OBJECT_RVA 0x04549988U
#define PLACEMENT_FIRST_PERSON 0x13U
#define PLACEMENT_THIRD_PERSON 0x18U
#define PLACEMENT_MAX_METERS 5.0f
#define PLACEMENT_MIN_METERS 0.3f
#define PLACEMENT_TURN_RADIANS 0.1f
#define PLACEMENT_SHOWN_MS 250U
#define PLACEMENT_UI_SETTLE_MS 500U
/* Deployables.txt row of the deck foundation. */
#define PLACEMENT_FOUNDATION 111U
/* The camera ray of the foundation mode, in metres from the eye. */
#define PLACEMENT_RAY_FROM 0.1f
#define PLACEMENT_RAY_TO 50.0f
/* How far inside its bounds a corner is traced. */
#define PLACEMENT_CORNER_INSET 0.1f

typedef struct { _Alignas(16) float x; float y, z, w; } placement_vec;
typedef void *(*placement_trace_fn)(void *, const placement_vec *, const placement_vec *, uint32_t, uint32_t,
                                    void *, placement_vec *, placement_vec *, void *, void *);
/* An instruction whose last four bytes address code or data of ours. */
typedef struct { uint32_t rva; BYTE length, stock[9], ours[4]; } placement_operand;
static placement_operand placement_operands[] = {
    /* call update relay */
    {0x011e4afbU, 5, {0xe8,0x39,0x95,0xec,0xfe}, {0}},
    /* addss xmm11,[one metre]: from the player to the near edge of the preview */
    {0x010b8c75U, 9, {0xf3,0x44,0x0f,0x58,0x1d,0xb2,0x9f,0x6a,0x02}, {0}},
    /* call trace: the vertical ray that finds the ground under the preview */
    {0x010b8f0fU, 5, {0xe8,0xbf,0x41,0x01,0xff}, {0}},
    /* movaps xmm6,[blue]: colour of the ghost left after a click */
    {0x010ba14eU, 7, {0x0f,0x28,0x35,0x6b,0xfb,0x6f,0x02}, {0}},
    /* call query: what the preview's box overlaps, then its box toward the player */
    {0x010b92a9U, 5, {0xe8,0xa8,0xb1,0xf6,0xfe}, {0}},
    {0x010b93b9U, 5, {0xe8,0x98,0xb0,0xf6,0xfe}, {0}},
};
static const BYTE placement_update_guard[] = {
    0x40,0x53,0x48,0x83,0xec,0x20,0x48,0x8b,0xd9,0xe8,0x4a,0xc2,0xf9,0xfe,
    0x48,0x8b,0xcb,0xe8,0x59,0xb3,0xfb,0xfe,0x48,0x8b,0xcb,0x48,0x83,0xc4,
    0x20,0x5b,0xe9,0xa6,0x35,0xf7,0xfe
};
static const BYTE placement_ghost_guard[] = {
    0x48,0x8b,0xc4,0x55,0x41,0x56,0x41,0x57,0x48,0x8d,0x68,0xa1,0x48,0x81,
    0xec,0xf0,0x00,0x00,0x00,0x48,0xc7,0x45,0x1f,0xfe
};
static const BYTE placement_transform_guard[] = {
    0x48,0x8b,0xc4,0x48,0x89,0x78,0x10,0x55,0x48,0x8d,0x68,0xb8,0x48,0x81,
    0xec,0x40,0x01,0x00,0x00,0x48,0x89,0x58,0x08,0x4c,0x8d,0x4c,0x24,0x60
};
static const BYTE placement_view_type_guard[] = {
    0x48,0x8b,0x89,0xd8,0x82,0x03,0x00,0x48,0x85,0xc9,0x75,0x03,0x33,0xc0,
    0xc3,0x48,0x8b,0x01,0x48,0xff,0x60,0x08
};
/* Whether a shown interface window takes the input: the game reads it before
 * any key of the infantry controller, the view toggle included. */
static const BYTE placement_ui_capture_guard[] = {
    0x40,0x53,0x48,0x83,0xec,0x20,0x48,0x8b,0x99,0x98,0x00,0x00,0x00,0x48,
    0x85,0xdb,0x74,0x60,0x48,0x83,0xc3,0x08,0x74,0x5a
};
/* What the weapon's fire calls when its fire group carries a deployable: if
 * the preview is valid, it leaves the ghost and sends Deployable.Place. */
static const BYTE placement_place_guard[] = {
    0x40,0x57,0x48,0x83,0xec,0x60,0x48,0xc7,0x44,0x24,0x20,0xfe,0xff,0xff,0xff,
    0x48,0x89,0x5c,0x24,0x70,0x48,0x89,0x74,0x24,0x78,0x49,0x8b,0xf0,0x48,0x8b,0xd9
};
static const placement_vec placement_blue = {0.5f, 0.5f, 1.0f, 0.9f};

static BYTE *placement_base;
static volatile LONG placement_enabled;
/* Read by the game through the rewritten operands. */
static float *placement_reach;
static placement_vec *placement_colour;
static volatile LONG placement_wheel;
static volatile ULONGLONG placement_shown_at;
/* The preview is shown and no window takes the input: the left button is ours. */
static volatile LONG placement_aiming;
static volatile LONG placement_click;
static WNDPROC placement_window_stock;
static BOOL placement_turning;
static float placement_heading;
static BOOL placement_view_held;
static ULONGLONG placement_ui_busy_at;
/* The manager while the game updates its preview. */
static BYTE *placement_updating;

static uintptr_t placement_virtual(BYTE *object, SIZE_T slot) {
    uintptr_t vt = stance_ptr(object), fn;
    if (vt < (uintptr_t)(placement_base + 0x36a0000) || vt >= (uintptr_t)(placement_base + 0x6b35000)) return 0;
    fn = stance_ptr((void *)(vt + slot));
    return fn >= (uintptr_t)(placement_base + 0x1000) && fn < (uintptr_t)(placement_base + 0x36a0000) ? fn : 0;
}
static BOOL placement_camera(placement_vec *eye, placement_vec *look) {
    BYTE *camera = (BYTE *)stance_ptr((BYTE *)stance_ptr(placement_base + 0x476e748) + 0x50);
    return stance_read(camera + 0x30, look, sizeof(*look)) && stance_read(camera + 0x40, eye, sizeof(*eye));
}
/* Distance from the player to the preview's near edge, which the game reads:
 * where the camera aims on level ground, five metres away at most, less the
 * half preview the game adds itself. */
static float placement_aim(BYTE *preview) {
    typedef const void *(*position_fn)(BYTE *);
    typedef void (*bounds_fn)(BYTE *, placement_vec *);
    BYTE *player = (BYTE *)stance_ptr((BYTE *)stance_ptr(placement_base + 0x476d290) + 0x780);
    uintptr_t position = placement_virtual(player, 0x190), bounds = placement_virtual(preview, 0x168);
    placement_vec eye, look, feet, box[4];
    float edge = PLACEMENT_MAX_METERS, along, x, z;
    if (!position || !placement_camera(&eye, &look) ||
        !stance_read(((position_fn)position)(player), &feet, sizeof(feet))) return 1.0f;
    if (look.y < 0.0f && eye.y > feet.y) {
        along = (eye.y - feet.y) / -look.y;
        x = eye.x + look.x * along - feet.x;
        z = eye.z + look.z * along - feet.z;
        edge = sqrtf(x * x + z * z);
    }
    if (bounds) {
        ((bounds_fn)bounds)(preview, box);
        edge -= 0.5f * fmaxf(box[1].x - box[0].x, box[1].z - box[0].z);
    }
    return fminf(fmaxf(edge, PLACEMENT_MIN_METERS), PLACEMENT_MAX_METERS);
}
/* The heading is the camera's when the preview appears, then only the wheel's. */
static float placement_turned(void) {
    return placement_heading -
        PLACEMENT_TURN_RADIANS * (float)InterlockedCompareExchange(&placement_wheel, 0, 0) / (float)WHEEL_DELTA;
}
static void placement_turn(BYTE *manager, BYTE *preview) {
    typedef void (*transform_fn)(BYTE *, float *, float *);
    placement_vec eye, look;
    float *pose = (float *)(manager + 0x2060);
    if (!placement_turning) {
        if (!placement_camera(&eye, &look)) return;
        placement_heading = atan2f(look.x, look.z);
        InterlockedExchange(&placement_wheel, 0);
        placement_turning = TRUE;
    }
    pose[4] = placement_turned();
    ((transform_fn)(placement_base + PLACEMENT_TRANSFORM_RVA))(preview, pose, pose + 4);
}
/* The game's ground trace under the preview. For a foundation it becomes Just
 * Survive's: the camera ray finds the centre, each corner is traced down
 * through the model's height and the floor stands level on the highest. As in
 * Just Survive, every corner must find ground and the stilts, as deep as the
 * model below its floor, must reach the lowest. The normal the game reads
 * tells it: straight up, the preview is level and passes the slope limit;
 * straight down, the game refuses it. */
static void *placement_trace(void *world, const placement_vec *from, const placement_vec *to, uint32_t mask,
                             uint32_t layers, void *ignore, placement_vec *hit, placement_vec *normal,
                             void *arg9, void *arg10) {
    typedef void (*bounds_fn)(BYTE *, placement_vec *);
    placement_trace_fn trace = (placement_trace_fn)(placement_base + PLACEMENT_TRACE_RVA);
    BYTE *manager = placement_updating, *preview;
    placement_vec eye, look, start, end, box[4], top, bottom, ground, slope;
    uintptr_t bounds;
    void *spot;
    float heading, highest = -FLT_MAX, lowest = FLT_MAX;
    unsigned int corner;
    BOOL level = TRUE;
    if (!manager || stance_u32(manager + 0x2040) != PLACEMENT_FOUNDATION ||
        !(preview = (BYTE *)stance_ptr(manager + 0x2048)) || !(bounds = placement_virtual(preview, 0x168)) ||
        !placement_camera(&eye, &look))
        return trace(world, from, to, mask, layers, ignore, hit, normal, arg9, arg10);
    start = (placement_vec){eye.x + look.x * PLACEMENT_RAY_FROM, eye.y + look.y * PLACEMENT_RAY_FROM,
                            eye.z + look.z * PLACEMENT_RAY_FROM, 1.0f};
    end = (placement_vec){eye.x + look.x * PLACEMENT_RAY_TO, eye.y + look.y * PLACEMENT_RAY_TO,
                          eye.z + look.z * PLACEMENT_RAY_TO, 1.0f};
    spot = trace(world, &start, &end, mask, layers, ignore, hit, normal, arg9, arg10);
    if (!spot) return NULL;
    ((bounds_fn)bounds)(preview, box);
    heading = placement_turning ? placement_turned() : atan2f(look.x, look.z);
    for (corner = 0; corner < 4; ++corner) {
        float x = corner & 1 ? box[1].x - PLACEMENT_CORNER_INSET : box[0].x + PLACEMENT_CORNER_INSET;
        float z = corner & 2 ? box[1].z - PLACEMENT_CORNER_INSET : box[0].z + PLACEMENT_CORNER_INSET;
        top = (placement_vec){hit->x + x * cosf(heading) + z * sinf(heading), hit->y + box[1].y,
                              hit->z - x * sinf(heading) + z * cosf(heading), 1.0f};
        bottom = top;
        bottom.y = hit->y + box[0].y - PLACEMENT_CORNER_INSET;
        if (!trace(world, &top, &bottom, mask, layers, ignore, &ground, &slope, arg9, arg10)) {
            level = FALSE;
            break;
        }
        highest = fmaxf(highest, ground.y);
        lowest = fminf(lowest, ground.y);
    }
    if (level) {
        hit->y = highest;
        level = highest - lowest < fabsf(box[0].y);
    }
    *normal = (placement_vec){0.0f, level ? 1.0f : -1.0f, 0.0f, 0.0f};
    return spot;
}
/* The game's overlap queries around the preview, which refuse it if they
 * touch anything but the player. Just Survive refuses a foundation only over
 * another entity: the rocks and props of the map leave a foundation's queries,
 * buildings, players, vehicles and constructions stay in them. */
static void placement_query(BYTE *collider) {
    typedef void (*query_fn)(BYTE *);
    BYTE *manager = placement_updating;
    if (manager && stance_u32(manager + 0x2040) == PLACEMENT_FOUNDATION)
        *(uint32_t *)(collider + 0x5c) &= ~stance_u32((void *)stance_ptr(placement_base + PLACEMENT_STATIC_OBJECT_RVA));
    ((query_fn)(placement_base + PLACEMENT_QUERY_RVA))(collider);
}
/* The game tints the ghost a click leaves with the "Visualizer" material
 * effect, as Just Survive tints its preview. Its routine only reads the ghost
 * field: offset to the preview field, it tints the preview instead. */
static void placement_tint(BYTE *manager) {
    typedef void (*ghost_fn)(BYTE *);
    static const placement_vec green = {0.0f, 1.0f, 0.0f, 0.5f}, red = {1.0f, 0.0f, 0.0f, 0.5f};
    BYTE valid = 0;
    (void)stance_read(manager + 0x2044, &valid, 1);
    *placement_colour = valid ? green : red;
    ((ghost_fn)(placement_base + PLACEMENT_GHOST_RVA))(manager + 0x2048 - 0x2088);
    *placement_colour = placement_blue;
}
/* First person while the preview is shown, the view toggle included, then
 * back to the view the player prefers, which the selector returns. Like the
 * game's own view toggle, it waits while a window takes the input, and half
 * a second more: a view changed as the inventory closes leaves the interface
 * stuck. */
static void placement_view(BOOL shown) {
    typedef unsigned int (*type_fn)(BYTE *);
    typedef void (*set_fn)(BYTE *, unsigned int);
    typedef BOOLEAN (*capture_fn)(BYTE *);
    BYTE *game = (BYTE *)stance_ptr(placement_base + 0x476dc08);
    BYTE *ui = game ? (BYTE *)stance_ptr(game + 0x384d8) : NULL;
    ULONGLONG now = GetTickCount64();
    unsigned int type;
    if (!ui || stance_u32(game + 0x382d0) || ((capture_fn)(placement_base + PLACEMENT_UI_CAPTURE_RVA))(ui))
        placement_ui_busy_at = now;
    if ((!shown && !placement_view_held) || now - placement_ui_busy_at < PLACEMENT_UI_SETTLE_MS) return;
    placement_view_held = shown;
    type = ((type_fn)(placement_base + PLACEMENT_VIEW_TYPE_RVA))(game);
    if (shown && type == PLACEMENT_THIRD_PERSON)
        ((set_fn)(placement_base + 0xf71710))(game, PLACEMENT_FIRST_PERSON);
    else if (!shown && type == PLACEMENT_FIRST_PERSON &&
             ((type_fn)(placement_base + 0xee0f20))(game) == PLACEMENT_THIRD_PERSON)
        ((set_fn)(placement_base + 0xf71710))(game, PLACEMENT_THIRD_PERSON);
}
/* While a preview is shown the wheel turns it, and while no window takes the
 * input the left button places it. Neither reaches the game, which would
 * cycle weapons with the wheel and swing the weapon in hand. */
static BOOL placement_mouse(USHORT buttons) {
    if (buttons & RI_MOUSE_WHEEL) return TRUE;
    if (!InterlockedCompareExchange(&placement_aiming, 0, 0) ||
        !(buttons & (RI_MOUSE_LEFT_BUTTON_DOWN | RI_MOUSE_LEFT_BUTTON_UP)))
        return FALSE;
    if (buttons & RI_MOUSE_LEFT_BUTTON_DOWN) InterlockedExchange(&placement_click, 1);
    return TRUE;
}
static LRESULT CALLBACK placement_window(HWND window, UINT message, WPARAM wparam, LPARAM lparam) {
    if (GetTickCount64() - placement_shown_at < PLACEMENT_SHOWN_MS) {
        if (message == WM_MOUSEWHEEL) {
            InterlockedExchangeAdd(&placement_wheel, GET_WHEEL_DELTA_WPARAM(wparam));
            return 0;
        }
        if (message == WM_INPUT) {
            RAWINPUT raw;
            UINT size = sizeof(raw);
            if (GetRawInputData((HRAWINPUT)lparam, RID_INPUT, &raw, &size, sizeof(raw.header)) != (UINT)-1 &&
                raw.header.dwType == RIM_TYPEMOUSE && placement_mouse(raw.data.mouse.usButtonFlags))
                return DefWindowProcW(window, message, wparam, lparam);
        }
    }
    return CallWindowProcW(placement_window_stock, window, message, wparam, lparam);
}
/* A click places the preview as the weapon's fire would: the game checks it
 * is valid, leaves its ghost and sends Deployable.Place with the loadout slot
 * in hand. */
static void placement_place(BYTE *manager) {
    typedef BOOLEAN (*place_fn)(BYTE *, void *, const uint32_t *);
    BYTE *client = (BYTE *)stance_ptr(placement_base + 0x476df38);
    uint32_t slot;
    if (client && stance_read(client + 0xf690, &slot, sizeof(slot)))
        ((place_fn)(placement_base + PLACEMENT_PLACE_RVA))(manager, NULL, &slot);
}
static void placement_listen(void) {
    HWND window = GetForegroundWindow();
    DWORD pid = 0;
    if (placement_window_stock) return;
    GetWindowThreadProcessId(window, &pid);
    if (pid != GetCurrentProcessId()) return;
    placement_window_stock = (WNDPROC)GetWindowLongPtrW(window, GWLP_WNDPROC);
    if (placement_window_stock) SetWindowLongPtrW(window, GWLP_WNDPROC, (LONG_PTR)placement_window);
}
static void placement_update(BYTE *manager, unsigned int elapsed) {
    typedef void (*update_fn)(BYTE *, unsigned int);
    BOOL enabled = InterlockedCompareExchange(&placement_enabled, 0, 0) != 0, shown;
    BYTE *preview;
    *placement_reach = enabled ? placement_aim((BYTE *)stance_ptr(manager + 0x2048)) : 1.0f;
    placement_updating = enabled ? manager : NULL;
    ((update_fn)(placement_base + PLACEMENT_UPDATE_RVA))(manager, elapsed);
    placement_updating = NULL;
    if (InterlockedExchange(&placement_click, 0) && placement_aiming) placement_place(manager);
    preview = (BYTE *)stance_ptr(manager + 0x2048);
    shown = enabled && preview && (int)stance_u32(manager + 0x2040) > 0;
    if (shown) {
        placement_shown_at = GetTickCount64();
        placement_listen();
        placement_turn(manager, preview);
        placement_tint(manager);
    } else {
        placement_turning = FALSE;
    }
    placement_view(shown);
    InterlockedExchange(&placement_aiming, shown && GetTickCount64() - placement_ui_busy_at >= PLACEMENT_UI_SETTLE_MS);
}
/* Rewrites every operand, or none, while no thread executes them. */
static BOOL placement_swap(BOOL install) {
    thread_gate_window windows[ARRAYSIZE(placement_operands)];
    DWORD protection[ARRAYSIZE(placement_operands)];
    thread_gate gate;
    unsigned int i, writable = 0;
    BOOL ok = TRUE;
    for (i = 0; i < ARRAYSIZE(placement_operands); ++i) {
        windows[i].start = placement_base + placement_operands[i].rva;
        windows[i].length = placement_operands[i].length;
    }
    if (!thread_gate_freeze(&gate, "placement", windows, ARRAYSIZE(windows))) return FALSE;
    for (i = 0; i < ARRAYSIZE(placement_operands); ++i) {
        const placement_operand *o = &placement_operands[i];
        const BYTE *site = windows[i].start;
        ok = ok && exact_bytes(site, o->stock, o->length - 4U) &&
            exact_bytes(site + o->length - 4U, install ? o->stock + o->length - 4U : o->ours, 4);
    }
    while (ok && writable < ARRAYSIZE(placement_operands)) {
        ok = VirtualProtect((void *)windows[writable].start, windows[writable].length,
                            PAGE_EXECUTE_READWRITE, &protection[writable]);
        writable += ok;
    }
    for (i = 0; ok && i < ARRAYSIZE(placement_operands); ++i) {
        const placement_operand *o = &placement_operands[i];
        memcpy((BYTE *)windows[i].start + o->length - 4U, install ? o->ours : o->stock + o->length - 4U, 4);
    }
    if (ok) ok = FlushInstructionCache(GetCurrentProcess(), NULL, 0);
    while (writable--)
        if (!restore_page_protection((void *)windows[writable].start, windows[writable].length, protection[writable]))
            ok = FALSE;
    thread_gate_thaw(&gate);
    return ok;
}
static BOOL placement_restore(void) {
    return InterlockedExchange(&placement_enabled, 0) == 0 || placement_swap(FALSE);
}
static void placement_install(BYTE *base) {
    BYTE *bridge = NULL, *targets[ARRAYSIZE(placement_operands)];
    SYSTEM_INFO info;
    DWORD old;
    if (!exact_bytes(base + PLACEMENT_UPDATE_RVA, placement_update_guard, sizeof(placement_update_guard)) ||
        !exact_bytes(base + PLACEMENT_GHOST_RVA, placement_ghost_guard, sizeof(placement_ghost_guard)) ||
        !exact_bytes(base + PLACEMENT_TRANSFORM_RVA, placement_transform_guard, sizeof(placement_transform_guard)) ||
        !exact_bytes(base + PLACEMENT_VIEW_TYPE_RVA, placement_view_type_guard, sizeof(placement_view_type_guard)) ||
        !exact_bytes(base + PLACEMENT_UI_CAPTURE_RVA, placement_ui_capture_guard, sizeof(placement_ui_capture_guard)) ||
        !exact_bytes(base + PLACEMENT_PLACE_RVA, placement_place_guard, sizeof(placement_place_guard)) ||
        !exact_bytes(base + 0xee0f20, reboot_selector_guard, sizeof(reboot_selector_guard)) ||
        !exact_bytes(base + 0xf71710, reboot_setter_guard, sizeof(reboot_setter_guard))) {
        patch_log("ROTK placement: guard mismatch; skipped.\n"); return;
    }
    GetSystemInfo(&info);
    /* One executable page for the jumps to the update, the trace and the
     * query, one writable for the reach and the colour the game reads. */
    for (uintptr_t delta = 0x08000000; delta < 0x70000000 && !bridge; delta += info.dwAllocationGranularity)
        bridge = VirtualAlloc(base + delta, 8192, MEM_RESERVE | MEM_COMMIT, PAGE_READWRITE);
    if (!bridge) { patch_log("ROTK placement: bridge allocation refused.\n"); return; }
    stance_jump(bridge, (void *)(uintptr_t)placement_update);
    stance_jump(bridge + 16, (void *)(uintptr_t)placement_trace);
    stance_jump(bridge + 32, (void *)(uintptr_t)placement_query);
    if (!VirtualProtect(bridge, 4096, PAGE_EXECUTE_READ, &old) || !FlushInstructionCache(GetCurrentProcess(), bridge, 4096)) {
        VirtualFree(bridge, 0, MEM_RELEASE); return;
    }
    placement_base = base;
    placement_reach = (float *)(bridge + 4096);
    placement_colour = (placement_vec *)(bridge + 4096 + 16);
    *placement_reach = 1.0f;
    *placement_colour = placement_blue;
    targets[0] = bridge; targets[1] = (BYTE *)placement_reach;
    targets[2] = bridge + 16; targets[3] = (BYTE *)placement_colour;
    targets[4] = targets[5] = bridge + 32;
    for (unsigned int i = 0; i < ARRAYSIZE(placement_operands); ++i) {
        placement_operand *o = &placement_operands[i];
        int32_t operand = (int32_t)(targets[i] - (base + o->rva + o->length));
        memcpy(o->ours, &operand, 4);
    }
    InterlockedExchange(&placement_enabled, 1);
    if (!placement_swap(TRUE)) {
        InterlockedExchange(&placement_enabled, 0);
        patch_log("ROTK placement: guarded installation refused; disabled.\n"); return;
    }
    patch_log("ROTK placement: aimed, turned by the wheel, tinted, placed by the left button, first person, foundations level and over props.\n");
}
