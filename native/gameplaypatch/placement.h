/* Just Survive 2016 placement on the native deployable preview. The game's
 * update still shows the preview; this patch then poses it and judges it the
 * way the construction manager of the Just Survive client does, so that it
 * turns green or red by the same rules:
 * - a foundation (the deck, the ground tamper, the shacks) stands where the
 *   camera ray, fifty metres long, meets the world. Each corner is traced down
 *   through the model's height and must find natural ground; the floor stands
 *   level on the highest corner and the stilts, as deep as the model below its
 *   floor, must reach the lowest. The ground under its centre must be natural
 *   too, and only entities of natural matter, a rock or a tamper, may stand in
 *   its box.
 * - any other object stands where the camera aims, five metres from the player
 *   at most, on a slope of thirty degrees at most and not on a tree. Its
 *   corners and its centre stand on natural ground or on wood, concrete,
 *   ceramic, carpet, asphalt, metal or plastic; no entity but the one aimed at
 *   stands in its box and no wall or slope crosses it.
 * The two lists of matter are those the Just Survive server sends in
 * Construction.Unknown. The mouse wheel turns the preview by 0.1 rad, the left
 * button places it as shown without swinging the weapon in hand, and Escape
 * puts it away instead of opening the menu: the client selects the fists
 * again, which the server reads as the end of the placement.
 * Owns two 32-bit operands, restored when the marker goes: the manager update
 * call at RVA 11E4AFB and the ghost colour at 10BA14E. The update runs on the
 * game thread; the wheel, the buttons and the keys on the window thread.
 */
#include <float.h>
#include <math.h>

#define PLACEMENT_UPDATE_RVA 0x010b7c10U
#define PLACEMENT_GHOST_RVA 0x010ba020U
#define PLACEMENT_TRANSFORM_RVA 0x025bdcc0U
#define PLACEMENT_UI_CAPTURE_RVA 0x01c153b0U
#define PLACEMENT_PLACE_RVA 0x010b6e40U
/* The game's loadout slot selection and, inside it, its Loadout.SelectSlot. */
#define PLACEMENT_SELECT_RVA 0x0115e740U
#define PLACEMENT_SELECT_PACKET_RVA 0x0115e826U
/* Jumps to the game's ray, sweep, overlap box, overlap query, query contact
 * and memory release. */
#define PLACEMENT_RAY_RVA 0x000cd0d3U
#define PLACEMENT_SWEEP_RVA 0x0004bc18U
#define PLACEMENT_BOX_RVA 0x00018435U
#define PLACEMENT_QUERY_RVA 0x00024456U
#define PLACEMENT_CONTACT_RVA 0x00072cffU
#define PLACEMENT_FREE_RVA 0x00095377U
/* The game's lookup of a socket of a model by its name (ActorSockets.xml). */
#define PLACEMENT_SOCKET_RVA 0x02588b00U
/* Game globals: the physics world, the entity registry, the camera holder,
 * the local player's context, the client and the game. */
#define PLACEMENT_WORLD_RVA 0x0476e178U
#define PLACEMENT_ENTITIES_RVA 0x0476df68U
#define PLACEMENT_CAMERA_RVA 0x0476e748U
#define PLACEMENT_PLAYER_RVA 0x0476d290U
#define PLACEMENT_CLIENT_RVA 0x0476df38U
#define PLACEMENT_GAME_RVA 0x0476dc08U
#define PLACEMENT_SOCKETS_RVA 0x0476e038U
/* Physics object types: an entity of the map, the terrain, a tree. */
#define PLACEMENT_ENTITY 0x046e0d10U
#define PLACEMENT_TERRAIN 0x046e0c88U
#define PLACEMENT_TREE 0x0632a6e8U
/* Pointers to the bits of the collision groups. */
#define PLACEMENT_GROUP_TERRAIN 0x04549978U
#define PLACEMENT_GROUP_STRUCTURE 0x04549980U
#define PLACEMENT_GROUP_STATIC 0x04549988U
#define PLACEMENT_GROUP_PLAYER 0x04549990U
#define PLACEMENT_GROUP_VEHICLE 0x045499a8U
#define PLACEMENT_GROUP_DYNAMIC 0x045499b0U
#define PLACEMENT_GROUP_TREE 0x04549a40U
#define PLACEMENT_GROUP_LOOT 0x04549a50U
#define PLACEMENT_GROUP_PLACED 0x04549a58U
#define PLACEMENT_GROUP_ANY 0x04549a98U
/* The client's loadout selection; the slot in hand is its field 0x78. */
#define PLACEMENT_LOADOUTS 0xf618U
#define PLACEMENT_FISTS_SLOT 7U
/* After Escape, how long a click waits for the server to take the preview away. */
#define PLACEMENT_CANCEL_MS 1000U
#define PLACEMENT_TURN_RADIANS 0.1f
#define PLACEMENT_SHOWN_MS 250U
#define PLACEMENT_UI_SETTLE_MS 500U
/* Just Survive's constants: the camera ray in metres from the eye, the corner
 * inset and overlap margin, which is also the radius of the sweep that finds
 * the matter under a point, the reach and slope of a free object, the
 * smallest half side of an overlap box. */
#define PLACEMENT_RAY_FROM 0.1f
#define PLACEMENT_RAY_TO 50.0f
#define PLACEMENT_INSET 0.1f
#define PLACEMENT_REACH 5.0f
#define PLACEMENT_SLOPE 0.5235988f
#define PLACEMENT_MIN_HALF 0.025f
/* A piece on a socket: its overlap margin, as Just Survive's, and the reach
 * of the server, beyond which it would not place it. */
#define PLACEMENT_SOCKET_MARGIN 0.275f
#define PLACEMENT_SOCKET_REACH 30.0f
/* MaterialTypes.txt: DEFAULT and ROCKGREY. */
#define PLACEMENT_DEFAULT 0
#define PLACEMENT_ROCK 48
/* Construction.Unknown's lists: natural matter (dirt, rock, sand, ice, grass,
 * snow, and ROTK's mud, counted as dirt), then the built surfaces a free
 * object may also stand on (wood, concrete, ceramic, carpet, asphalt, metal,
 * plastics). */
static const int32_t placement_matters[] = {46, 45, 47, 48, 49, 50, 12, 7, 15, 8, 5, 10, 44, 57, 27, 2, 55, 56};
#define PLACEMENT_NATURAL 10U
#define PLACEMENT_SURFACES 18U

typedef struct { _Alignas(16) float x; float y, z, w; } placement_vec;
typedef void *(*placement_ray_fn)(void *, const placement_vec *, const placement_vec *, uint32_t, uint32_t, void *,
                                  placement_vec *, placement_vec *, float *, int32_t *);
typedef void *(*placement_sweep_fn)(void *, float, const placement_vec *, const placement_vec *, uint32_t, uint32_t,
                                    void *, placement_vec *, placement_vec *, float *, int32_t *, BYTE, BYTE);
/* The model posed in the world: where its origin stands, its three axes and
 * the rotation that turns it so. */
typedef struct { placement_vec origin, x, y, z, turn; } placement_frame;
/* The first bytes of a function the patch calls or a jump it goes through. */
typedef struct { uint32_t rva; BYTE length, bytes[35]; } placement_guard;
static const placement_guard placement_guards[] = {
    /* the manager's update */
    {PLACEMENT_UPDATE_RVA, 35, {0x40,0x53,0x48,0x83,0xec,0x20,0x48,0x8b,0xd9,0xe8,0x4a,0xc2,0xf9,0xfe,0x48,0x8b,0xcb,
                                0xe8,0x59,0xb3,0xfb,0xfe,0x48,0x8b,0xcb,0x48,0x83,0xc4,0x20,0x5b,0xe9,0xa6,0x35,0xf7,0xfe}},
    /* the ghost's tint */
    {PLACEMENT_GHOST_RVA, 24, {0x48,0x8b,0xc4,0x55,0x41,0x56,0x41,0x57,0x48,0x8d,0x68,0xa1,0x48,0x81,0xec,0xf0,0x00,0x00,
                               0x00,0x48,0xc7,0x45,0x1f,0xfe}},
    /* the preview's transform */
    {PLACEMENT_TRANSFORM_RVA, 28, {0x48,0x8b,0xc4,0x48,0x89,0x78,0x10,0x55,0x48,0x8d,0x68,0xb8,0x48,0x81,0xec,0x40,0x01,
                                   0x00,0x00,0x48,0x89,0x58,0x08,0x4c,0x8d,0x4c,0x24,0x60}},
    /* whether a shown interface window takes the input: the game reads it
     * before any key of the infantry controller */
    {PLACEMENT_UI_CAPTURE_RVA, 24, {0x40,0x53,0x48,0x83,0xec,0x20,0x48,0x8b,0x99,0x98,0x00,0x00,0x00,0x48,0x85,0xdb,
                                    0x74,0x60,0x48,0x83,0xc3,0x08,0x74,0x5a}},
    /* what the weapon's fire calls when its fire group carries a deployable:
     * if the preview is valid, it leaves the ghost and sends Deployable.Place */
    {PLACEMENT_PLACE_RVA, 31, {0x40,0x57,0x48,0x83,0xec,0x60,0x48,0xc7,0x44,0x24,0x20,0xfe,0xff,0xff,0xff,0x48,0x89,
                               0x5c,0x24,0x70,0x48,0x89,0x74,0x24,0x78,0x49,0x8b,0xf0,0x48,0x8b,0xd9}},
    /* what the game calls when the player picks a weapon slot: unless the zone
     * blocks weapon switching, it sends Loadout.SelectSlot (0x76, 6) for the
     * slot and selects it; then that packet's opcode and sub-opcode */
    {PLACEMENT_SELECT_RVA, 30, {0x48,0x8b,0xc4,0x55,0x57,0x41,0x54,0x41,0x56,0x41,0x57,0x48,0x8d,0x68,0xa1,0x48,0x81,
                                0xec,0x00,0x01,0x00,0x00,0x48,0xc7,0x45,0x87,0xfe,0xff,0xff,0xff}},
    {PLACEMENT_SELECT_PACKET_RVA, 23, {0xb8,0x76,0x00,0x00,0x00,0x66,0x89,0x44,0x24,0x30,0xc6,0x44,0x24,0x32,0x00,0xc7,
                                       0x44,0x24,0x38,0x06,0x00,0x00,0x00}},
    /* the ray: world, from, to, query, mask, ignored, hit, normal, fraction,
     * matter of the terrain met */
    {PLACEMENT_RAY_RVA, 5, {0xe9,0x08,0xbf,0xc6,0x00}},
    {0x00d38fe0U, 30, {0x48,0x8b,0xc4,0x57,0x48,0x81,0xec,0x90,0x00,0x00,0x00,0x48,0xc7,0x40,0xd8,0xfe,0xff,0xff,0xff,
                       0x48,0x89,0x58,0x08,0x48,0x89,0x68,0x10,0x48,0x89,0x70}},
    /* the sweep of a sphere: world, radius, from, to, query, mask, ignored,
     * hit, normal, fraction, matter of the terrain met, two flags */
    {PLACEMENT_SWEEP_RVA, 5, {0xe9,0x93,0xe0,0xce,0x00}},
    {0x00d39cb0U, 18, {0x4c,0x8b,0xdc,0x48,0x81,0xec,0x88,0x00,0x00,0x00,0x49,0xc7,0x43,0xe8,0xfe,0xff,0xff,0xff}},
    /* the overlap box: collider, centre, rotation, half sides */
    {PLACEMENT_BOX_RVA, 5, {0xe9,0x16,0x99,0x64,0x02}},
    {0x02661d50U, 24, {0xf2,0x0f,0x10,0x02,0xf2,0x0f,0x11,0x41,0x24,0x8b,0x42,0x08,0x89,0x41,0x2c,0xf2,0x0f,0x10,0x02,
                       0xf2,0x0f,0x11,0x41,0x30}},
    /* the query of a collider */
    {PLACEMENT_QUERY_RVA, 5, {0xe9,0xa5,0xbc,0x63,0x02}},
    {0x02660100U, 19, {0x40,0x53,0x48,0x83,0xec,0x20,0x48,0x8b,0xd9,0x8b,0x81,0xbc,0x00,0x00,0x00,0x85,0xc0,0x74,0x0b}},
    /* a contact of the query, held */
    {PLACEMENT_CONTACT_RVA, 5, {0xe9,0xdc,0xb8,0x5e,0x02}},
    {0x0265e5e0U, 18, {0x40,0x53,0x48,0x83,0xec,0x30,0x48,0x83,0xc1,0x38,0xc7,0x44,0x24,0x20,0x00,0x00,0x00,0x00}},
    /* the release of a reference count */
    {PLACEMENT_FREE_RVA, 5, {0xe9,0xac,0xa7,0xbd,0x01}},
    /* the socket lookup: sockets, network, skeleton and model resources,
     * name, error; the record holds the socket's local matrix at 0x30 */
    {PLACEMENT_SOCKET_RVA, 27, {0x48,0x89,0x5c,0x24,0x08,0x48,0x89,0x6c,0x24,0x10,0x48,0x89,0x74,0x24,0x18,0x57,0x41,
                                0x56,0x41,0x57,0x48,0x81,0xec,0xe0,0x00,0x00,0x00}},
};
/* An instruction whose last four bytes address code or data of ours. */
typedef struct { uint32_t rva; BYTE length, stock[9], ours[4]; } placement_operand;
static placement_operand placement_operands[] = {
    /* call update relay */
    {0x011e4afbU, 5, {0xe8,0x39,0x95,0xec,0xfe}, {0}},
    /* movaps xmm6,[blue]: colour of the ghost left after a click */
    {0x010ba14eU, 7, {0x0f,0x28,0x35,0x6b,0xfb,0x6f,0x02}, {0}},
};
static const placement_vec placement_blue = {0.5f, 0.5f, 1.0f, 0.9f};

static BYTE *placement_base;
static volatile LONG placement_enabled;
/* Read by the game through the rewritten operand. */
static placement_vec *placement_colour;
static volatile LONG placement_wheel;
static volatile ULONGLONG placement_shown_at;
/* The preview is shown and no window takes the input: the left button is ours. */
static volatile LONG placement_aiming;
static volatile LONG placement_click;
/* Escape pressed over the preview, for the game thread. */
static volatile LONG placement_escape;
/* This preview had its Escape: the next one opens the menu. */
static volatile LONG placement_cancelled;
static ULONGLONG placement_cancelled_at;
/* Window thread: Escape's press was ours, so are its repeats and release. */
static BOOL placement_escape_held;
static WNDPROC placement_window_stock;
static BOOL placement_turning;
static float placement_heading;
static ULONGLONG placement_ui_busy_at;
/* The last pose, heading and verdict: the preview keeps them while the
 * camera ray meets nothing. */
static placement_vec placement_spot;
static float placement_shown;
static BOOL placement_spot_valid, placement_spotted;

static uintptr_t placement_virtual(BYTE *object, SIZE_T slot) {
    uintptr_t vt = stance_ptr(object), fn;
    if (vt < (uintptr_t)(placement_base + 0x36a0000) || vt >= (uintptr_t)(placement_base + 0x6b35000)) return 0;
    fn = stance_ptr((void *)(vt + slot));
    return fn >= (uintptr_t)(placement_base + 0x1000) && fn < (uintptr_t)(placement_base + 0x36a0000) ? fn : 0;
}
static BOOL placement_camera(placement_vec *eye, placement_vec *look) {
    BYTE *camera = (BYTE *)stance_ptr((BYTE *)stance_ptr(placement_base + PLACEMENT_CAMERA_RVA) + 0x50);
    return stance_read(camera + 0x30, look, sizeof(*look)) && stance_read(camera + 0x40, eye, sizeof(*eye));
}
static BOOL placement_feet(placement_vec *feet) {
    typedef const void *(*position_fn)(BYTE *);
    BYTE *player = (BYTE *)stance_ptr((BYTE *)stance_ptr(placement_base + PLACEMENT_PLAYER_RVA) + 0x780);
    uintptr_t position = placement_virtual(player, 0x190);
    return position && stance_read(((position_fn)position)(player), feet, sizeof(*feet));
}
static uint32_t placement_group(uint32_t rva) { return stance_u32((void *)stance_ptr(placement_base + rva)); }
/* Just Survive's masks: the ground (0x1a000007: terrain, structures, static
 * objects, trees, loot, placed objects), what the camera aims at (and dynamic
 * objects: 0x1a000087) and what may stand in a box (0x120000ce: structures,
 * static objects, players, vehicles, dynamic objects, trees, placed objects). */
static uint32_t placement_ground(void) {
    return placement_group(PLACEMENT_GROUP_TERRAIN) | placement_group(PLACEMENT_GROUP_STRUCTURE) |
           placement_group(PLACEMENT_GROUP_STATIC) | placement_group(PLACEMENT_GROUP_TREE) |
           placement_group(PLACEMENT_GROUP_LOOT) | placement_group(PLACEMENT_GROUP_PLACED);
}
static uint32_t placement_sight(void) { return placement_ground() | placement_group(PLACEMENT_GROUP_DYNAMIC); }
static uint32_t placement_crowd(void) {
    return placement_group(PLACEMENT_GROUP_STRUCTURE) | placement_group(PLACEMENT_GROUP_STATIC) |
           placement_group(PLACEMENT_GROUP_PLAYER) | placement_group(PLACEMENT_GROUP_VEHICLE) |
           placement_group(PLACEMENT_GROUP_DYNAMIC) | placement_group(PLACEMENT_GROUP_TREE) |
           placement_group(PLACEMENT_GROUP_PLACED);
}
/* The game's ray: the physics object it meets first, where, its normal and,
 * on the terrain, the matter met. */
static BYTE *placement_ray(const placement_vec *from, const placement_vec *to, uint32_t mask, placement_vec *hit,
                           placement_vec *normal, int32_t *matter) {
    float fraction = 0.0f;
    *matter = -1;
    return (BYTE *)((placement_ray_fn)(placement_base + PLACEMENT_RAY_RVA))(
        (void *)stance_ptr(placement_base + PLACEMENT_WORLD_RVA), from, to, placement_group(PLACEMENT_GROUP_ANY), mask,
        NULL, hit, normal, &fraction, matter);
}
static BOOL placement_is(BYTE *object, uint32_t type) {
    return ((stance_u32(object + 0xf8) ^ stance_u32(placement_base + type)) & 0x7fffffffU) == 0 &&
           stance_u32(object + 0xfc) == stance_u32(placement_base + type + 4);
}
/* Drops a reference the game handed over, as the game does. */
static void placement_release(BYTE *object) {
    typedef void (*free_fn)(void *, unsigned int);
    typedef void (*destroy_fn)(BYTE *);
    volatile LONG *count = (volatile LONG *)stance_ptr(object + 8);
    LONG strong, weak;
    if (!count) return;
    strong = InterlockedDecrement(count);
    weak = InterlockedDecrement(count + 1);
    if (!weak) ((free_fn)(placement_base + PLACEMENT_FREE_RVA))((void *)count, 0x10);
    if (!strong) ((destroy_fn)stance_ptr((void *)(stance_ptr(object) + 8)))(object);
}
/* The matter of the map entity a physics object belongs to, or -2 when the
 * entity is gone: its model's MaterialType. ROTK's rocks and boulders carry
 * DEFAULT where Just Survive's carry ROCKGREY: by their model's name they
 * count as rock. */
static BYTE *placement_held(uint32_t id) {
    typedef void **(*find_fn)(BYTE *, BYTE **, const uint32_t *);
    BYTE *entities = (BYTE *)stance_ptr(placement_base + PLACEMENT_ENTITIES_RVA), *found[2] = {NULL, NULL};
    uintptr_t find = entities ? placement_virtual(entities, 0x38) : 0;
    if (find) ((find_fn)find)(entities, found, &id);
    return found[0];
}
static int32_t placement_entity(BYTE *object) {
    BYTE *found[1] = {placement_held(stance_u32(object + 0x100))}, *model;
    char name[96] = {0};
    int32_t matter = -1;
    if (!found[0]) return -2;
    if ((model = (BYTE *)stance_ptr(found[0] + 0x3c0))) matter = (int32_t)stance_u32(model + 0x670);
    if (matter == PLACEMENT_DEFAULT && stance_read((void *)stance_ptr(found[0] + 0x3b0), name, sizeof(name) - 1)) {
        for (char *c = name; *c; ++c)
            if (*c >= 'A' && *c <= 'Z') *c = (char)(*c - 'A' + 'a');
        if (strstr(name, "rock") || strstr(name, "boulder")) matter = PLACEMENT_ROCK;
    }
    placement_release(found[0]);
    return matter;
}
/* The matter under a point (Just Survive's FUN_1407751f0): a sphere of 0.1 m
 * swept along the model's up axis, from half its height above the point,
 * 0.2 m at least, down ten metres. An entity gives its model's matter, the
 * terrain its own, anything else (a tree, nothing) none. */
static int32_t placement_matter(placement_vec at, float height, const placement_vec *up) {
    float lift = fmaxf(0.5f * height, 0.2f);
    placement_vec from = {at.x + up->x * lift, at.y + up->y * lift, at.z + up->z * lift, 1.0f};
    placement_vec to = {at.x - up->x * 10.0f, at.y - up->y * 10.0f, at.z - up->z * 10.0f, 1.0f}, hit, normal;
    float fraction = 0.0f;
    int32_t matter = -1;
    BYTE *object = (BYTE *)((placement_sweep_fn)(placement_base + PLACEMENT_SWEEP_RVA))(
        (void *)stance_ptr(placement_base + PLACEMENT_WORLD_RVA), PLACEMENT_INSET, &from, &to,
        placement_group(PLACEMENT_GROUP_ANY), placement_ground(), NULL, &hit, &normal, &fraction, &matter, 0, 0);
    if (!object) return -1;
    if (placement_is(object, PLACEMENT_ENTITY)) return placement_entity(object);
    return placement_is(object, PLACEMENT_TERRAIN) ? matter : -1;
}
static BOOL placement_on(int32_t matter, unsigned int list) {
    for (unsigned int i = 0; i < list; ++i)
        if (placement_matters[i] == matter) return TRUE;
    return FALSE;
}
/* The model at a spot, turned by the heading. A free object also leans from
 * straight up to the ground's normal, as Just Survive leans its preview, and
 * is judged so; the server stands it upright, as the preview shows it. */
static placement_frame placement_pose(const placement_vec *spot, float heading, const placement_vec *normal) {
    float c = cosf(heading), s = sinf(heading);
    placement_frame f = {*spot, {c, 0.0f, -s, 0.0f}, {0.0f, 1.0f, 0.0f, 0.0f}, {s, 0.0f, c, 0.0f},
                         {0.0f, sinf(0.5f * heading), 0.0f, cosf(0.5f * heading)}};
    placement_vec *axes[3] = {&f.x, &f.y, &f.z};
    float lean, w;
    /* Rodrigues' rotation about up x normal: the axis is as long as the sine
     * of the angle, the normal's height its cosine. */
    if (!normal || normal->y >= 1.0f || normal->y <= -1.0f) return f;
    lean = 1.0f / (1.0f + normal->y);
    for (unsigned int i = 0; i < 3; ++i) {
        placement_vec v = *axes[i];
        float dot = normal->z * v.x - normal->x * v.z;
        *axes[i] = (placement_vec){v.x * normal->y + normal->x * v.y + normal->z * dot * lean,
                                   v.y * normal->y - normal->z * v.z - normal->x * v.x,
                                   v.z * normal->y + normal->z * v.y - normal->x * dot * lean, 0.0f};
    }
    /* The lean's quaternion, then the heading's. */
    w = sqrtf(0.5f * (1.0f + normal->y));
    f.turn = (placement_vec){(normal->z * f.turn.w + normal->x * f.turn.y) * 0.5f / w, w * f.turn.y,
                             (normal->z * f.turn.y - normal->x * f.turn.w) * 0.5f / w, w * f.turn.w};
    return f;
}
static placement_vec placement_point(const placement_frame *f, float x, float y, float z) {
    return (placement_vec){f->origin.x + x * f->x.x + y * f->y.x + z * f->z.x,
                           f->origin.y + x * f->x.y + y * f->y.y + z * f->z.y,
                           f->origin.z + x * f->x.z + y * f->y.z + z * f->z.z, 1.0f};
}
/* Each corner, 0.1 m inside the bounds, traced through the model's height
 * to 0.1 m below it, must find ground; under it, on the level of the highest
 * ground found so far, the matter must be listed (Just Survive's
 * FUN_140770680). */
static BOOL placement_corners(const placement_frame *f, const placement_vec box[2], unsigned int list, float *highest,
                              float *lowest) {
    for (unsigned int corner = 0; corner < 4; ++corner) {
        float x = corner & 1 ? box[1].x - PLACEMENT_INSET : box[0].x + PLACEMENT_INSET;
        float z = corner & 2 ? box[1].z - PLACEMENT_INSET : box[0].z + PLACEMENT_INSET;
        placement_vec top = placement_point(f, x, box[1].y, z), bottom = placement_point(f, x, box[0].y - PLACEMENT_INSET, z);
        placement_vec ground, normal;
        int32_t matter;
        if (!placement_ray(&top, &bottom, placement_ground(), &ground, &normal, &matter)) return FALSE;
        *highest = fmaxf(*highest, ground.y);
        *lowest = fminf(*lowest, ground.y);
        bottom.y = *highest;
        if (!placement_on(placement_matter(bottom, box[1].y - box[0].y, &f->y), list)) return FALSE;
    }
    return TRUE;
}
/* The matter under the model's centre, its bounds' centre beside its origin
 * as if it were not turned. */
static BOOL placement_centre(const placement_frame *f, const placement_vec box[2], unsigned int list) {
    placement_vec centre = {f->origin.x + 0.5f * (box[0].x + box[1].x), f->origin.y + 0.5f * (box[0].y + box[1].y),
                            f->origin.z + 0.5f * (box[0].z + box[1].z), 1.0f};
    return placement_on(placement_matter(centre, box[1].y - box[0].y, &f->y), list);
}
/* Just Survive's overlap test (FUN_140773450): the model's box, a margin
 * inside its bounds and posed with it. Only entities of the map count, the one aimed
 * at excepted; a foundation lets through those of natural matter. */
static BOOL placement_crowded(BYTE *manager, const placement_frame *f, const placement_vec box[2], uint32_t aimed,
                              BOOL foundation, float margin) {
    typedef void (*box_fn)(BYTE *, const placement_vec *, const placement_vec *, const placement_vec *);
    typedef void (*query_fn)(BYTE *);
    typedef BYTE **(*contact_fn)(BYTE *, BYTE **);
    BYTE *collider = (BYTE *)stance_ptr(manager + 0x20c8), *contacts;
    placement_vec centre = placement_point(f, 0.5f * (box[0].x + box[1].x), 0.5f * (box[0].y + box[1].y),
                                           0.5f * (box[0].z + box[1].z));
    placement_vec half = {fmaxf(0.5f * (box[1].x - box[0].x) - margin, PLACEMENT_MIN_HALF),
                          fmaxf(0.5f * (box[1].y - box[0].y) - margin, PLACEMENT_MIN_HALF),
                          fmaxf(0.5f * (box[1].z - box[0].z) - margin, PLACEMENT_MIN_HALF), 0.0f};
    BOOL crowded = FALSE;
    int count;
    if (!collider) return TRUE;
    ((box_fn)(placement_base + PLACEMENT_BOX_RVA))(collider, &centre, &f->turn, &half);
    *(uint32_t *)(collider + 0x5c) = placement_crowd();
    ((query_fn)(placement_base + PLACEMENT_QUERY_RVA))(collider);
    count = (int)stance_u32(collider + 0x78);
    contacts = (BYTE *)stance_ptr(collider + 0x70);
    for (int i = 0; i < count && !crowded; ++i) {
        BYTE *held[2] = {NULL, NULL};
        ((contact_fn)(placement_base + PLACEMENT_CONTACT_RVA))(contacts + i * 0x40, held);
        if (!held[0]) continue;
        if (placement_is(held[0], PLACEMENT_ENTITY) && stance_u32(held[0] + 0x100) != aimed) {
            int32_t matter = placement_entity(held[0]);
            crowded = matter != -2 && (!foundation || !placement_on(matter, PLACEMENT_NATURAL));
        }
        placement_release(held[0]);
    }
    return crowded;
}
/* No wall or slope crosses a free object: rays at mid-height from the corners
 * of its box to its centre meet nothing (Just Survive's FUN_140770210). */
static BOOL placement_crossed(const placement_frame *f, const placement_vec box[2]) {
    float y = 0.5f * (box[0].y + box[1].y);
    placement_vec centre = placement_point(f, 0.5f * (box[0].x + box[1].x), y, 0.5f * (box[0].z + box[1].z));
    for (unsigned int corner = 0; corner < 4; ++corner) {
        placement_vec from = placement_point(f, box[corner & 1].x, y, box[corner >> 1].z), hit, normal;
        int32_t matter;
        if (placement_ray(&from, &centre, placement_ground(), &hit, &normal, &matter)) return TRUE;
    }
    return FALSE;
}
/* Deployables.txt rows placed in Just Survive's foundation mode: the deck
 * foundation, the ground tamper and the three shacks. */
static BOOL placement_foundation(unsigned int row) {
    return row == 111U || row == 116U || row == 120U || row == 121U || row == 123U;
}
/* The placement sends the heading in 1/256 turn, truncated toward zero: the
 * preview shows that heading, a hair past the step so that it truncates to
 * itself. */
static float placement_snap(float heading) {
    const float turn = 6.28318531f, step = turn / 256.0f;
    float q = roundf(remainderf(heading, turn) / step);
    if (q >= 128.0f) q -= 256.0f;
    return (q + copysignf(0.01f, q)) * step;
}
/* The heading is the camera's when the preview appears, then only the
 * wheel's, unless a socket gives it. */
static float placement_turned(void) {
    return placement_snap(placement_heading - PLACEMENT_TURN_RADIANS *
                          (float)InterlockedCompareExchange(&placement_wheel, 0, 0) / (float)WHEEL_DELTA);
}
/* Deployables.txt rows of the pieces Just Survive places on a socket of the
 * construction aimed at (ConstructionSocketBound): the socket, the item's
 * STRING_PARAM1, which the game's lookup reads in any case; whether the wheel
 * turns them by quarter turns (PARAM1); whether they skip the overlap test
 * (PARAM3). */
typedef struct { uint32_t row; const char *socket; BOOL turns, unchecked; } placement_socketed;
static const placement_socketed placement_socketeds[] = {
    {132, "PerimeterWall", FALSE, FALSE}, /* metal wall */
    {133, "PerimeterWall", FALSE, FALSE}, /* metal gate */
    {134, "PerimeterWall", FALSE, FALSE}, /* metal doorway */
    {135, "WallStack", FALSE, FALSE},     /* upper metal wall */
    {136, "Structure", TRUE, FALSE},      /* shelter */
    {137, "Structure", TRUE, FALSE},      /* large shelter */
    {138, "Structure", TRUE, FALSE},      /* structure stairs */
    {139, "Structure", TRUE, FALSE},      /* lookout tower */
    {140, "Roof", TRUE, FALSE},           /* upper level shelter */
    {141, "Roof", TRUE, FALSE},           /* upper level large shelter */
    {142, "Roof", TRUE, FALSE},           /* upper level stairs */
    {143, "LoveShackDoor", FALSE, FALSE}, /* metal door, wooden door */
    {144, "WoodShackDoor", FALSE, FALSE}, /* basic shack door */
    {145, "ramp", FALSE, TRUE},           /* foundation ramp */
    {146, "ramp", TRUE, TRUE},            /* foundation stairs */
    {147, "expansion", FALSE, TRUE},      /* foundation expansion */
    {148, "Crop", TRUE, FALSE},           /* corn and wheat seeds */
};
static const placement_socketed *placement_socketed_row(uint32_t row) {
    for (unsigned int i = 0; i < ARRAYSIZE(placement_socketeds); ++i)
        if (placement_socketeds[i].row == row) return &placement_socketeds[i];
    return NULL;
}
/* A socket of an entity's model posed in the world: its local matrix, rows
 * x, y, z and translation, times the entity's. */
static BOOL placement_socket(BYTE *entity, const float world[16], const char *name, float out[16]) {
    typedef BYTE *(*socket_fn)(void *, void *, void *, void *, const char *, void *);
    BYTE *record = ((socket_fn)(placement_base + PLACEMENT_SOCKET_RVA))(
        (void *)stance_ptr(placement_base + PLACEMENT_SOCKETS_RVA), NULL, NULL, (void *)stance_ptr(entity + 0x3b0), name,
        NULL);
    float local[16];
    if (!record || !stance_read(record + 0x30, local, sizeof(local))) return FALSE;
    for (unsigned int r = 0; r < 4; ++r)
        for (unsigned int c = 0; c < 4; ++c)
            out[r * 4 + c] = local[r * 4] * world[c] + local[r * 4 + 1] * world[4 + c] +
                             local[r * 4 + 2] * world[8 + c] + local[r * 4 + 3] * world[12 + c];
    return TRUE;
}
/* Just Survive's socket placement (FUN_140770ff0). On the construction aimed
 * at, the socket of the piece's name or else, numbered from 00 to 98, the one
 * nearest the point aimed at among those in front of the player. The piece
 * stands exactly there, turned as the socket and, when it allows, by quarter
 * turns of the wheel; unless it skips the test, no entity but the
 * construction stands in its box, 0.275 m inside its bounds. Nothing found:
 * it stays where the camera aims, red. */
static BOOL placement_socketed_pose(BYTE *manager, const placement_socketed *s, BYTE *aimed,
                                    const placement_vec *look, const placement_vec box[2], placement_vec *spot,
                                    float *heading) {
    typedef const float *(*matrix_fn)(BYTE *);
    BYTE *entity = placement_is(aimed, PLACEMENT_ENTITY) ? placement_held(stance_u32(aimed + 0x100)) : NULL, *pose;
    uintptr_t matrix = 0;
    float world[16], socket[16], best[16], nearest = FLT_MAX;
    placement_vec feet = *spot;
    placement_frame f;
    BOOL found = FALSE;
    char name[64];
    if (!entity) return FALSE;
    pose = (BYTE *)stance_ptr(entity + 0x360);
    if (pose && (matrix = placement_virtual(pose, 0x18)) && stance_read(((matrix_fn)matrix)(pose), world, sizeof(world))) {
        if ((found = placement_socket(entity, world, s->socket, best)) == FALSE) {
            BOOL ahead = placement_feet(&feet);
            for (int i = 0; i < 99; ++i) {
                float d;
                snprintf(name, sizeof(name), "%s%02d", s->socket, i);
                if (!placement_socket(entity, world, name, socket) ||
                    (ahead && (socket[12] - feet.x) * look->x + (socket[13] - feet.y) * look->y +
                                      (socket[14] - feet.z) * look->z < 0.0f))
                    continue;
                d = (socket[12] - spot->x) * (socket[12] - spot->x) + (socket[13] - spot->y) * (socket[13] - spot->y) +
                    (socket[14] - spot->z) * (socket[14] - spot->z);
                if (d < nearest) {
                    nearest = d;
                    memcpy(best, socket, sizeof(best));
                    found = TRUE;
                }
            }
        }
    }
    placement_release(entity);
    if (!found) return FALSE;
    *spot = (placement_vec){best[12], best[13], best[14], 1.0f};
    *heading = placement_snap(atan2f(best[8], best[10]) -
                              (s->turns ? 1.57079633f * roundf((float)InterlockedCompareExchange(&placement_wheel, 0, 0) /
                                                               (float)WHEEL_DELTA)
                                        : 0.0f));
    f = placement_pose(spot, *heading, NULL);
    return (!placement_feet(&feet) ||
            sqrtf((spot->x - feet.x) * (spot->x - feet.x) + (spot->y - feet.y) * (spot->y - feet.y) +
                  (spot->z - feet.z) * (spot->z - feet.z)) <= PLACEMENT_SOCKET_REACH) &&
           (s->unchecked ||
            !placement_crowded(manager, &f, box, stance_u32(aimed + 0x100), FALSE, PLACEMENT_SOCKET_MARGIN));
}
/* Poses and judges the preview after the game's update, which leaves its own
 * pose and verdict. When the camera ray meets nothing within fifty metres,
 * the preview keeps its last pose and colour, as in Just Survive, and a click
 * places it there rather than at the ray's end. */
static void placement_judge(BYTE *manager, BYTE *preview) {
    typedef void (*bounds_fn)(BYTE *, placement_vec *);
    uintptr_t bounds = placement_virtual(preview, 0x168);
    const placement_socketed *socketed = placement_socketed_row(stance_u32(manager + 0x2040));
    placement_vec eye, look, from, to, spot, normal, box[4], feet;
    placement_frame f;
    float heading, length, highest = -FLT_MAX, lowest = FLT_MAX;
    int32_t matter;
    BYTE *aimed;
    BOOL valid;
    if (!bounds || !placement_camera(&eye, &look)) {
        manager[0x2044] = 0;
        return;
    }
    from = (placement_vec){eye.x + look.x * PLACEMENT_RAY_FROM, eye.y + look.y * PLACEMENT_RAY_FROM,
                           eye.z + look.z * PLACEMENT_RAY_FROM, 1.0f};
    to = (placement_vec){eye.x + look.x * PLACEMENT_RAY_TO, eye.y + look.y * PLACEMENT_RAY_TO,
                         eye.z + look.z * PLACEMENT_RAY_TO, 1.0f};
    heading = placement_turning ? placement_turned() : placement_snap(atan2f(look.x, look.z));
    if (!(aimed = placement_ray(&from, &to, placement_sight(), &spot, &normal, &matter))) {
        if (placement_spotted) *(placement_vec *)(manager + 0x2060) = placement_spot;
        else placement_shown = heading;
        manager[0x2044] = (BYTE)(placement_spotted && placement_spot_valid);
        return;
    }
    ((bounds_fn)bounds)(preview, box);
    spot.w = 1.0f;
    length = sqrtf(normal.x * normal.x + normal.y * normal.y + normal.z * normal.z);
    normal = length > 0.0f ? (placement_vec){normal.x / length, normal.y / length, normal.z / length, 0.0f}
                           : (placement_vec){0.0f, 1.0f, 0.0f, 0.0f};
    if (socketed) {
        valid = placement_socketed_pose(manager, socketed, aimed, &look, box, &spot, &heading);
    } else if (placement_foundation(stance_u32(manager + 0x2040))) {
        f = placement_pose(&spot, heading, NULL);
        valid = placement_corners(&f, box, PLACEMENT_NATURAL, &highest, &lowest) && highest - lowest < fabsf(box[0].y);
        if (valid) {
            spot.y = highest;
            f = placement_pose(&spot, heading, NULL);
            valid = placement_centre(&f, box, PLACEMENT_NATURAL) && !placement_crowded(manager, &f, box, 0, TRUE, PLACEMENT_INSET);
        }
    } else {
        f = placement_pose(&spot, heading, &normal);
        valid = placement_feet(&feet) &&
                sqrtf((spot.x - feet.x) * (spot.x - feet.x) + (spot.y - feet.y) * (spot.y - feet.y) +
                      (spot.z - feet.z) * (spot.z - feet.z)) <= PLACEMENT_REACH &&
                normal.y >= cosf(PLACEMENT_SLOPE) && !placement_is(aimed, PLACEMENT_TREE) &&
                placement_corners(&f, box, PLACEMENT_SURFACES, &highest, &lowest) &&
                !placement_crowded(manager, &f, box,
                                   placement_is(aimed, PLACEMENT_ENTITY) ? stance_u32(aimed + 0x100) : 0, FALSE,
                                   PLACEMENT_INSET) &&
                placement_centre(&f, box, PLACEMENT_SURFACES) && !placement_crossed(&f, box);
    }
    *(placement_vec *)(manager + 0x2060) = spot;
    manager[0x2044] = (BYTE)valid;
    placement_shown = heading;
    placement_spot = spot;
    placement_spot_valid = valid;
    placement_spotted = TRUE;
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
    /* Upright, as the server stands the object: the game tilts the preview
     * along the ground in the camera's direction. */
    pose[4] = placement_shown;
    pose[5] = pose[6] = 0.0f;
    ((transform_fn)(placement_base + PLACEMENT_TRANSFORM_RVA))(preview, pose, pose + 4);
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
/* Notes when a window takes the input. The left button stays the game's
 * while one does and half a second after, so the click that closes the
 * inventory over the preview does not place it. */
static void placement_ui(void) {
    typedef BOOLEAN (*capture_fn)(BYTE *);
    BYTE *game = (BYTE *)stance_ptr(placement_base + PLACEMENT_GAME_RVA);
    BYTE *ui = game ? (BYTE *)stance_ptr(game + 0x384d8) : NULL;
    if (!ui || stance_u32(game + 0x382d0) || ((capture_fn)(placement_base + PLACEMENT_UI_CAPTURE_RVA))(ui))
        placement_ui_busy_at = GetTickCount64();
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
/* While no window takes the input, Escape puts the preview away instead of
 * opening the menu. The game reads the keyboard from raw input only: its
 * press, repeats and release never reach it. Once per preview: if the server
 * leaves it, the next Escape opens the menu. Raw input also comes while the
 * game is in the background, where the keys are not the player's. */
static BOOL placement_key(WPARAM code, const RAWKEYBOARD *key) {
    if (key->VKey != VK_ESCAPE) return FALSE;
    if (placement_escape_held) {
        if (key->Flags & RI_KEY_BREAK) placement_escape_held = FALSE;
        return TRUE;
    }
    if ((key->Flags & RI_KEY_BREAK) || GET_RAWINPUT_CODE_WPARAM(code) != RIM_INPUT ||
        !InterlockedCompareExchange(&placement_aiming, 0, 0) ||
        InterlockedCompareExchange(&placement_cancelled, 0, 0))
        return FALSE;
    placement_escape_held = TRUE;
    InterlockedExchange(&placement_escape, 1);
    return TRUE;
}
static LRESULT CALLBACK placement_window(HWND window, UINT message, WPARAM wparam, LPARAM lparam) {
    BOOL shown = GetTickCount64() - placement_shown_at < PLACEMENT_SHOWN_MS;
    if (shown && message == WM_MOUSEWHEEL) {
        InterlockedExchangeAdd(&placement_wheel, GET_WHEEL_DELTA_WPARAM(wparam));
        return 0;
    }
    if (message == WM_INPUT && (shown || placement_escape_held)) {
        RAWINPUT raw;
        UINT size = sizeof(raw);
        if (GetRawInputData((HRAWINPUT)lparam, RID_INPUT, &raw, &size, sizeof(raw.header)) != (UINT)-1 &&
            (raw.header.dwType == RIM_TYPEMOUSE ? shown && placement_mouse(raw.data.mouse.usButtonFlags)
             : raw.header.dwType == RIM_TYPEKEYBOARD && placement_key(wparam, &raw.data.keyboard)))
            return DefWindowProcW(window, message, wparam, lparam);
    }
    return CallWindowProcW(placement_window_stock, window, message, wparam, lparam);
}
/* A click places the preview as the weapon's fire would: the game checks it
 * is valid, leaves its ghost and sends Deployable.Place with the loadout slot
 * in hand. */
static void placement_place(BYTE *manager) {
    typedef BOOLEAN (*place_fn)(BYTE *, void *, const uint32_t *);
    BYTE *client = (BYTE *)stance_ptr(placement_base + PLACEMENT_CLIENT_RVA);
    uint32_t slot;
    if (client && stance_read(client + 0xf690, &slot, sizeof(slot)))
        ((place_fn)(placement_base + PLACEMENT_PLACE_RVA))(manager, NULL, &slot);
}
/* Escape selects the fists in hand again, as the game's own selection does:
 * Loadout.SelectSlot for slot 7, nothing changed in hand. The server gives the
 * fists their own fire group back and the preview goes. */
static BOOL placement_cancel(void) {
    typedef BOOLEAN (*select_fn)(BYTE *, const uint32_t *, BOOLEAN);
    BYTE *client = (BYTE *)stance_ptr(placement_base + PLACEMENT_CLIENT_RVA);
    uint32_t slot;
    return client && stance_read(client + PLACEMENT_LOADOUTS + 0x78, &slot, sizeof(slot)) &&
        slot == PLACEMENT_FISTS_SLOT &&
        ((select_fn)(placement_base + PLACEMENT_SELECT_RVA))(client + PLACEMENT_LOADOUTS, &slot, TRUE);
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
    if (InterlockedExchange(&placement_escape, 0) && placement_aiming) {
        InterlockedExchange(&placement_cancelled, 1);
        if (placement_cancel()) placement_cancelled_at = GetTickCount64();
    }
    /* The click places what the player saw: the pose and verdict of the last
     * update, the wheel's heading included. A click while the server takes
     * the preview away places nothing. */
    if (InterlockedExchange(&placement_click, 0) && placement_aiming &&
        GetTickCount64() - placement_cancelled_at >= PLACEMENT_CANCEL_MS)
        placement_place(manager);
    ((update_fn)(placement_base + PLACEMENT_UPDATE_RVA))(manager, elapsed);
    preview = (BYTE *)stance_ptr(manager + 0x2048);
    shown = enabled && preview && (int)stance_u32(manager + 0x2040) > 0;
    if (shown) {
        placement_shown_at = GetTickCount64();
        placement_listen();
        placement_judge(manager, preview);
        placement_turn(manager, preview);
        placement_tint(manager);
    } else {
        placement_turning = FALSE;
        placement_spotted = FALSE;
        InterlockedExchange(&placement_cancelled, 0);
    }
    placement_ui();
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
    for (unsigned int i = 0; i < ARRAYSIZE(placement_guards); ++i) {
        if (!exact_bytes(base + placement_guards[i].rva, placement_guards[i].bytes, placement_guards[i].length)) {
            patch_log("ROTK placement: guard mismatch; skipped.\n");
            return;
        }
    }
    GetSystemInfo(&info);
    /* One executable page for the jump to the update, one writable for the
     * colour the game reads. */
    for (uintptr_t delta = 0x08000000; delta < 0x70000000 && !bridge; delta += info.dwAllocationGranularity)
        bridge = VirtualAlloc(base + delta, 8192, MEM_RESERVE | MEM_COMMIT, PAGE_READWRITE);
    if (!bridge) { patch_log("ROTK placement: bridge allocation refused.\n"); return; }
    stance_jump(bridge, (void *)(uintptr_t)placement_update);
    if (!VirtualProtect(bridge, 4096, PAGE_EXECUTE_READ, &old) || !FlushInstructionCache(GetCurrentProcess(), bridge, 4096)) {
        VirtualFree(bridge, 0, MEM_RELEASE); return;
    }
    placement_base = base;
    placement_colour = (placement_vec *)(bridge + 4096);
    *placement_colour = placement_blue;
    targets[0] = bridge;
    targets[1] = (BYTE *)placement_colour;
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
    patch_log("ROTK placement: posed and judged as in Just Survive, turned by the wheel, tinted, placed by the left "
              "button, put away by Escape.\n");
}
