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
static BYTE *player[1], *preview[1], *registry[1], world[8];
static placement_vec feet = {10.0f, 0.0f, 20.0f, 1.0f}, tint;
static unsigned int updates, transforms;
static BYTE *operand_target(unsigned int i);

/* The collision groups and Just Survive's three masks. */
enum { TERRAIN = 0x1, STRUCTURE = 0x2, STATIC = 0x4, PLAYER = 0x8, VEHICLE = 0x10, DYNAMIC = 0x20, TREE = 0x40,
       LOOT = 0x80, PLACED = 0x100 };
#define GROUND (TERRAIN | STRUCTURE | STATIC | TREE | LOOT | PLACED)
#define SIGHT (GROUND | DYNAMIC)
#define CROWD (STRUCTURE | STATIC | PLAYER | VEHICLE | DYNAMIC | TREE | PLACED)
static uint32_t groups[] = {TERRAIN, STRUCTURE, STATIC, PLAYER, VEHICLE, DYNAMIC, TREE, LOOT, PLACED, 0xffffffffU};
static const uint32_t group_rvas[] = {PLACEMENT_GROUP_TERRAIN, PLACEMENT_GROUP_STRUCTURE, PLACEMENT_GROUP_STATIC,
                                      PLACEMENT_GROUP_PLAYER, PLACEMENT_GROUP_VEHICLE, PLACEMENT_GROUP_DYNAMIC,
                                      PLACEMENT_GROUP_TREE, PLACEMENT_GROUP_LOOT, PLACEMENT_GROUP_PLACED,
                                      PLACEMENT_GROUP_ANY};

/* The physics objects of the fake world: a type, the entity they belong to
 * and the references they hand out. */
typedef struct { BYTE bytes[0x108]; } body;
static body terrain, rock, car, house, tree, wall, deck;
static LONG body_counts[2] = {1, 1};
/* The map entities: a reference count, a model name and a model whose
 * MaterialType ROTK reads. */
typedef struct { BYTE bytes[0x3c8]; } entity;
static entity rock_entity, car_entity, house_entity, deck_entity;
static BYTE rock_model[0x680], car_model[0x680], house_model[0x680], deck_model[0x680];
static LONG entity_counts[2] = {1, 1};
static unsigned int frees, destroys;

/* Boxes standing in the world, and the terrain: the plane y = slope (x - 10)
 * of one matter. */
typedef struct { placement_vec lo, hi; uint32_t group; body *b; BOOL present; } solid;
static solid solids[6];
static float slope;
static int32_t ground_matter = 7;
static unsigned int rays, sweeps;

static void *meet(const placement_vec *from, const placement_vec *to, uint32_t mask, placement_vec *hit,
                  placement_vec *normal, int32_t *matter) {
    float d[3] = {to->x - from->x, to->y - from->y, to->z - from->z}, o[3] = {from->x, from->y, from->z};
    float best = 2.0f, t;
    void *met = NULL;
    assert(mask == GROUND || mask == SIGHT);
    t = (slope * (from->x - 10.0f) - from->y) / (d[1] - slope * d[0]);
    if (t >= 0.0f && t <= 1.0f) {
        best = t;
        met = &terrain;
        *normal = (placement_vec){-slope, 1.0f, 0.0f, 0.0f};
        *matter = ground_matter;
    }
    for (unsigned int i = 0; i < ARRAYSIZE(solids); ++i) {
        const solid *s = &solids[i];
        float lo[3] = {s->lo.x, s->lo.y, s->lo.z}, hi[3] = {s->hi.x, s->hi.y, s->hi.z}, t0 = 0.0f, t1 = 1.0f;
        BOOL crossed = s->present && (mask & s->group);
        for (unsigned int a = 0; a < 3 && crossed; ++a) {
            if (fabsf(d[a]) < 1e-9f) {
                crossed = o[a] >= lo[a] && o[a] <= hi[a];
            } else {
                float ta = (lo[a] - o[a]) / d[a], tb = (hi[a] - o[a]) / d[a];
                t0 = fmaxf(t0, fminf(ta, tb));
                t1 = fminf(t1, fmaxf(ta, tb));
                crossed = t0 <= t1;
            }
        }
        if (crossed && t0 < best) {
            best = t0;
            met = s->b;
            *normal = (placement_vec){0.0f, 1.0f, 0.0f, 0.0f};
            *matter = -1;
        }
    }
    if (met) *hit = (placement_vec){o[0] + best * d[0], o[1] + best * d[1], o[2] + best * d[2], 1.0f};
    return met;
}
static void *native_ray(void *w, const placement_vec *from, const placement_vec *to, uint32_t query, uint32_t mask,
                        void *ignore, placement_vec *hit, placement_vec *normal, float *fraction, int32_t *matter) {
    assert(w == world && query == 0xffffffffU && !ignore && fraction && matter && *matter == -1);
    assert(!((uintptr_t)hit & 15) && !((uintptr_t)normal & 15) && !((uintptr_t)from & 15) && !((uintptr_t)to & 15));
    ++rays;
    return meet(from, to, mask, hit, normal, matter);
}
static void *native_sweep(void *w, float radius, const placement_vec *from, const placement_vec *to, uint32_t query,
                          uint32_t mask, void *ignore, placement_vec *hit, placement_vec *normal, float *fraction,
                          int32_t *matter, BYTE a, BYTE b) {
    assert(w == world && radius == 0.1f && query == 0xffffffffU && mask == GROUND && !ignore && fraction && matter);
    assert(!a && !b && !((uintptr_t)from & 15) && !((uintptr_t)to & 15));
    ++sweeps;
    return meet(from, to, mask, hit, normal, matter);
}

/* The overlap box: its axis-aligned bounds meet those of the solids. */
static BYTE collider[0x80], contacts[6][0x40];
static placement_vec box_centre, box_turn, box_half;
static void native_box(BYTE *c, const placement_vec *centre, const placement_vec *turn, const placement_vec *half) {
    assert(c == collider && !((uintptr_t)turn & 15));
    box_centre = *centre;
    box_turn = *turn;
    box_half = *half;
}
static placement_vec rotated(const placement_vec *q, float x, float y, float z) {
    float r[3][3] = {{1 - 2 * (q->y * q->y + q->z * q->z), 2 * (q->x * q->y - q->z * q->w), 2 * (q->x * q->z + q->y * q->w)},
                     {2 * (q->x * q->y + q->z * q->w), 1 - 2 * (q->x * q->x + q->z * q->z), 2 * (q->y * q->z - q->x * q->w)},
                     {2 * (q->x * q->z - q->y * q->w), 2 * (q->y * q->z + q->x * q->w), 1 - 2 * (q->x * q->x + q->y * q->y)}};
    return (placement_vec){r[0][0] * x + r[0][1] * y + r[0][2] * z, r[1][0] * x + r[1][1] * y + r[1][2] * z,
                           r[2][0] * x + r[2][1] * y + r[2][2] * z, 0.0f};
}
static unsigned int queries;
static void native_query(BYTE *c) {
    placement_vec ex = rotated(&box_turn, box_half.x, 0, 0), ey = rotated(&box_turn, 0, box_half.y, 0),
                  ez = rotated(&box_turn, 0, 0, box_half.z);
    float extent[3] = {fabsf(ex.x) + fabsf(ey.x) + fabsf(ez.x), fabsf(ex.y) + fabsf(ey.y) + fabsf(ez.y),
                       fabsf(ex.z) + fabsf(ey.z) + fabsf(ez.z)};
    uint32_t n = 0;
    assert(c == collider && *(uint32_t *)(c + 0x5c) == CROWD);
    ++queries;
    for (unsigned int i = 0; i < ARRAYSIZE(solids); ++i) {
        const solid *s = &solids[i];
        if (s->present && (s->group & CROWD) && s->lo.x < box_centre.x + extent[0] &&
            s->hi.x > box_centre.x - extent[0] && s->lo.y < box_centre.y + extent[1] &&
            s->hi.y > box_centre.y - extent[1] && s->lo.z < box_centre.z + extent[2] &&
            s->hi.z > box_centre.z - extent[2])
            *(body **)contacts[n++] = s->b;
    }
    *(BYTE **)(c + 0x70) = (BYTE *)contacts;
    *(uint32_t *)(c + 0x78) = n;
}
/* A contact hands its physics object over with a reference. */
static BYTE **native_contact(BYTE *entry, BYTE **out) {
    out[0] = *(BYTE **)entry;
    out[1] = NULL;
    InterlockedIncrement(&body_counts[0]);
    InterlockedIncrement(&body_counts[1]);
    return out;
}
/* The entity registry finds an entity by its id, with a reference. */
static void **native_find(BYTE *r, BYTE **out, const uint32_t *id) {
    assert(r == (BYTE *)registry);
    out[0] = *id == 42   ? rock_entity.bytes
             : *id == 43 ? car_entity.bytes
             : *id == 44 ? house_entity.bytes
             : *id == 46 ? deck_entity.bytes
                         : NULL;
    out[1] = NULL;
    if (out[0]) {
        InterlockedIncrement(&entity_counts[0]);
        InterlockedIncrement(&entity_counts[1]);
    }
    return (void **)out;
}
/* A deck placed by a player, 15 m square, its floor 2.16 m up: its world
 * matrix and the sockets of its model, each a local matrix in its record. */
#define DECK_MODEL "Common_Structures_PlayerBuilt_WoodFoundation15m_JS.adr"
static BYTE deck_pose[8], sockets_registry[8];
static float deck_world[16] = {1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 0, 30, 1};
static const float *native_matrix(BYTE *p) { assert(p == deck_pose); return deck_world; }
typedef struct { const char *name; float x, y, z, yaw; float record[28]; } fake_socket;
static fake_socket deck_sockets[] = {
    {"PerimeterWall01", 0.0f, 2.16f, -7.5f, 0.0f, {0}},          {"PerimeterWall02", 0.0f, 2.16f, 7.5f, 3.14159265f, {0}},
    {"PerimeterWall03", -7.5f, 2.16f, 0.0f, 1.57079633f, {0}},   {"PerimeterWall04", 7.5f, 2.16f, 0.0f, -1.57079633f, {0}},
    {"Structure01", 0.0f, 2.16f, 0.0f, 0.0f, {0}},               {"WoodShackDoor", 0.0f, 2.16f, -7.0f, 3.14159265f, {0}},
};
static unsigned int socket_lookups;
static BYTE *native_socket(void *sockets, void *network, void *skeleton, const char *model, const char *name,
                           void *error) {
    assert(sockets == sockets_registry && !network && !skeleton && !error && !strcmp(model, DECK_MODEL));
    ++socket_lookups;
    for (unsigned int i = 0; i < ARRAYSIZE(deck_sockets); ++i) {
        fake_socket *s = &deck_sockets[i];
        float c = cosf(s->yaw), n = sinf(s->yaw), local[16] = {c, 0, -n, 0, 0, 1, 0, 0, n, 0, c, 0, s->x, s->y, s->z, 1};
        if (_stricmp(name, s->name)) continue;
        memcpy(s->record + 12, local, sizeof(local));
        return (BYTE *)s->record;
    }
    return NULL;
}
static void native_free(void *count, unsigned int size) { (void)count; assert(size == 0x10); ++frees; }
static void native_destroy(BYTE *object) { (void)object; ++destroys; }

/* The game's update leaves its own pose and verdict, which the patch replaces,
 * and the camera's heading and slope. */
#define CAMERA_HEADING 9.0f
static void native_update(BYTE *m, unsigned int elapsed) {
    assert(m == manager && elapsed == 16);
    ++updates;
    *(placement_vec *)(m + 0x2060) = (placement_vec){999.0f, 999.0f, 999.0f, 1.0f};
    m[0x2044] = 0;
    *(float *)(m + 0x2070) = CAMERA_HEADING;
    *(float *)(m + 0x2074) = 0.3f;
}
static placement_vec model[2] = {{-0.5f, 0.0f, -0.5f, 1.0f}, {0.5f, 0.6f, 0.5f, 1.0f}};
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
static BOOLEAN window_captures;
static BOOLEAN native_capture(BYTE *u) { assert(u == ui); return window_captures; }
static BYTE client[0xf700];
static unsigned int places, placed_slot;
static float placed_heading;
static BOOLEAN native_place(BYTE *m, void *weapon, const uint32_t *slot) {
    assert(m == manager && !weapon);
    ++places;
    placed_slot = *slot;
    placed_heading = *(float *)(m + 0x2070);
    return manager[0x2044];
}
static unsigned int selects;
static BOOLEAN native_select(BYTE *loadouts, const uint32_t *slot, BOOLEAN send) {
    assert(loadouts == client + 0xf618 && *slot == 7 && send);
    ++selects;
    return TRUE;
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
static void make_body(body *b, uint32_t type, uint32_t id) {
    memcpy(b->bytes + 0xf8, image + type, 8);
    *(uint32_t *)(b->bytes + 0x100) = id;
    *(LONG **)(b->bytes + 8) = body_counts;
    *(BYTE **)b->bytes = image + 0x3703000;
}
static void make_entity(entity *e, BYTE *model_bytes, int32_t matter, const char *name) {
    *(LONG **)(e->bytes + 8) = entity_counts;
    *(BYTE **)e->bytes = image + 0x3703000;
    *(const char **)(e->bytes + 0x3b0) = name;
    *(BYTE **)(e->bytes + 0x3c0) = model_bytes;
    *(int32_t *)(model_bytes + 0x670) = matter;
}
static void stand(unsigned int i, body *b, uint32_t group, placement_vec lo, placement_vec hi) {
    solids[i] = (solid){lo, hi, group, b, TRUE};
}
static void look(float x, float y, float z) {
    float length = sqrtf(x * x + y * y + z * z);
    *(placement_vec *)(camera + 0x30) = (placement_vec){x / length, y / length, z / length, 0.0f};
}
static void frame(void) { ((void (*)(BYTE *, unsigned int))(uintptr_t)operand_target(0))(manager, 16); }
static BOOL green(void) {
    frame();
    assert(tint.y == (manager[0x2044] ? 1.0f : 0.0f) && tint.x == (manager[0x2044] ? 0.0f : 1.0f));
    return manager[0x2044] == 1;
}
static BOOL close_to(float a, float b) { return fabsf(a - b) < 0.002f; }
static const placement_vec *pose(void) { return (const placement_vec *)(manager + 0x2060); }
static BOOL posed(float x, float y, float z) { return close_to(pose()->x, x) && close_to(pose()->y, y) && close_to(pose()->z, z); }

int main(void) {
    float *turn = (float *)(manager + 0x2070);
    unsigned int i;
    image = VirtualAlloc((void *)UINT64_C(0x140000000), 0x6400000, MEM_RESERVE | MEM_COMMIT, PAGE_EXECUTE_READWRITE);
    assert(image == (void *)UINT64_C(0x140000000));
    for (i = 0; i < ARRAYSIZE(placement_operands); ++i)
        memcpy(image + placement_operands[i].rva, placement_operands[i].stock, placement_operands[i].length);
    for (i = 0; i < ARRAYSIZE(placement_guards); ++i)
        if (placement_guards[i].rva != PLACEMENT_SWEEP_RVA)
            memcpy(image + placement_guards[i].rva, placement_guards[i].bytes, placement_guards[i].length);

    /* One guard missing: nothing is rewritten. */
    placement_install(image);
    assert(!placement_enabled && stock(0) && stock(1));
    memcpy(image + PLACEMENT_SWEEP_RVA, placement_guards[9].bytes, 5);
    assert(placement_guards[9].rva == PLACEMENT_SWEEP_RVA);
    placement_install(image);
    assert(placement_enabled && !stock(0) && !stock(1));
    assert(operand_target(1) == (BYTE *)placement_colour && !((uintptr_t)placement_colour & 15));
    assert(!memcmp(placement_colour, &placement_blue, sizeof(placement_blue)));

    /* The game: its functions, camera, player, preview and entities, the
     * virtual tables in its data and their functions in its code. */
    forward(image + PLACEMENT_UPDATE_RVA, native_update);
    forward(image + PLACEMENT_TRANSFORM_RVA, native_transform);
    forward(image + PLACEMENT_GHOST_RVA, native_ghost);
    forward(image + PLACEMENT_UI_CAPTURE_RVA, native_capture);
    forward(image + PLACEMENT_PLACE_RVA, native_place);
    forward(image + PLACEMENT_SELECT_RVA, native_select);
    forward(image + PLACEMENT_RAY_RVA, native_ray);
    forward(image + PLACEMENT_SWEEP_RVA, native_sweep);
    forward(image + PLACEMENT_BOX_RVA, native_box);
    forward(image + PLACEMENT_QUERY_RVA, native_query);
    forward(image + PLACEMENT_CONTACT_RVA, native_contact);
    forward(image + PLACEMENT_FREE_RVA, native_free);
    forward(image + 0x2000, native_position);
    forward(image + 0x2100, native_bounds);
    forward(image + 0x2200, native_find);
    forward(image + 0x2300, native_matrix);
    forward(image + PLACEMENT_SOCKET_RVA, native_socket);
    *(BYTE **)(image + 0x3704000 + 0x18) = image + 0x2300;
    *(BYTE **)deck_pose = image + 0x3704000;
    *(BYTE **)(image + PLACEMENT_SOCKETS_RVA) = sockets_registry;
    *(BYTE **)(image + 0x3700000 + 0x190) = image + 0x2000;
    *(BYTE **)(image + 0x3701000 + 0x168) = image + 0x2100;
    *(BYTE **)(image + 0x3702000 + 0x38) = image + 0x2200;
    *(void (**)(BYTE *))(image + 0x3703000 + 8) = native_destroy;
    player[0] = image + 0x3700000;
    preview[0] = image + 0x3701000;
    registry[0] = image + 0x3702000;
    for (i = 0; i < ARRAYSIZE(groups); ++i) *(uint32_t **)(image + group_rvas[i]) = &groups[i];
    *(uint32_t *)(image + PLACEMENT_ENTITY) = 0x1111U;
    *(uint32_t *)(image + PLACEMENT_ENTITY + 4) = 0x2222U;
    *(uint32_t *)(image + PLACEMENT_TERRAIN) = 0x3333U;
    *(uint32_t *)(image + PLACEMENT_TERRAIN + 4) = 0x4444U;
    *(uint32_t *)(image + PLACEMENT_TREE) = 0x5555U;
    *(uint32_t *)(image + PLACEMENT_TREE + 4) = 0x6666U;
    *(uint32_t *)(image + 0x10) = 0x7777U;
    make_body(&terrain, PLACEMENT_TERRAIN, 0);
    make_body(&rock, PLACEMENT_ENTITY, 42);
    make_body(&car, PLACEMENT_ENTITY, 43);
    make_body(&house, PLACEMENT_ENTITY, 44);
    make_body(&tree, PLACEMENT_TREE, 0);
    make_body(&wall, 0x10, 0);
    make_body(&deck, PLACEMENT_ENTITY, 46);
    /* ROTK's rocks carry DEFAULT; a wreck is metal, a house concrete. */
    make_entity(&rock_entity, rock_model, PLACEMENT_DEFAULT, "Common_Props_Rocks_Boulder01.adr");
    make_entity(&car_entity, car_model, 2, "Common_Props_Vehicle_Wreck01.adr");
    make_entity(&house_entity, house_model, 10, "Common_Structures_House01.adr");
    make_entity(&deck_entity, deck_model, 5, DECK_MODEL);
    *(BYTE **)(deck_entity.bytes + 0x360) = deck_pose;
    *(BYTE **)(image + PLACEMENT_WORLD_RVA) = world;
    *(BYTE **)(image + PLACEMENT_ENTITIES_RVA) = (BYTE *)registry;
    *(BYTE **)(image + PLACEMENT_CLIENT_RVA) = client;
    *(uint32_t *)(client + 0xf690) = 7;
    *(BYTE **)(image + PLACEMENT_GAME_RVA) = game;
    *(BYTE **)(game + 0x384d8) = ui;
    *(BYTE **)(image + PLACEMENT_CAMERA_RVA) = holder;
    *(BYTE **)(holder + 0x50) = camera;
    *(BYTE **)(image + PLACEMENT_PLAYER_RVA) = context;
    *(BYTE **)(context + 0x780) = (BYTE *)player;
    *(BYTE **)(manager + 0x20c8) = collider;
    *(placement_vec *)(camera + 0x40) = (placement_vec){10.0f, 1.6f, 20.0f, 1.0f};
    placement_window_stock = native_window;

    /* No preview: nothing is judged or moved and the wheel is the game's. */
    look(0.0f, -1.6f, 3.0f);
    frame();
    assert(updates == 1 && !transforms && !rays && posed(999.0f, 999.0f, 999.0f));
    assert(placement_window(NULL, WM_MOUSEWHEEL, MAKEWPARAM(0, WHEEL_DELTA), 0) == 77);

    /* A free object, 1 m wide and 0.6 m high, 3 m ahead on grass: it stands
     * where the camera aims, upright, and is green whatever the game said. */
    *(int *)(manager + 0x2040) = 108;
    *(BYTE **)(manager + 0x2048) = (BYTE *)preview;
    window_captures = TRUE;
    assert(green() && posed(10.0f, 0.0f, 23.0f) && transforms == 1 && turn[1] == 0.0f && turn[2] == 0.0f);
    assert(!memcmp(placement_colour, &placement_blue, sizeof(placement_blue)));
    /* Its overlap box: 0.1 m inside its bounds, around its centre. */
    assert(close_to(box_centre.y, 0.3f) && close_to(box_half.x, 0.4f) && close_to(box_half.y, 0.2f));
    /* Beyond five metres from the player: red. */
    look(0.0f, -1.6f, 8.0f);
    assert(!green() && posed(10.0f, 0.0f, 28.0f));
    look(0.0f, -1.6f, 3.0f);
    /* On a slope of 27 degrees it is judged leaning with the ground, as in
     * Just Survive: every corner finds it. It still shows upright. */
    slope = 0.5f;
    assert(green() && turn[1] == 0.0f && turn[2] == 0.0f);
    {
        placement_vec up = rotated(&box_turn, 0.0f, 1.0f, 0.0f), side = rotated(&box_turn, 1.0f, 0.0f, 0.0f);
        assert(close_to(up.x, -0.4472f) && close_to(up.y, 0.8944f) && close_to(up.z, 0.0f));
        assert(close_to(side.x, 0.8944f) && close_to(side.y, 0.4472f));
    }
    /* Steeper than thirty degrees: red. */
    slope = 0.7f;
    assert(!green());
    slope = 0.0f;
    /* Asphalt carries a free object, an unlisted matter does not. */
    ground_matter = 27;
    assert(green());
    ground_matter = 3;
    assert(!green());
    ground_matter = 7;
    /* A wreck in its box: red. */
    stand(0, &car, STATIC, (placement_vec){10.3f, 0.0f, 22.6f, 1.0f}, (placement_vec){12.0f, 1.5f, 23.4f, 1.0f});
    assert(!green());
    solids[0].present = FALSE;
    /* On the rock it aims at, sinking 0.1 m into it: the rock counts as rock
     * and the one aimed at may stand in its box. */
    model[0].y = -0.2f;
    model[1].y = 0.4f;
    stand(0, &rock, STATIC, (placement_vec){9.0f, 0.0f, 21.0f, 1.0f}, (placement_vec){11.0f, 0.5f, 25.0f, 1.0f});
    queries = 0;
    assert(green() && close_to(pose()->y, 0.5f) && queries == 1 && *(uint32_t *)(collider + 0x78) == 1);
    solids[0].present = FALSE;
    model[0].y = 0.0f;
    model[1].y = 0.6f;
    /* Aiming at a tree: red. */
    stand(0, &tree, TREE, (placement_vec){9.5f, 0.0f, 21.0f, 1.0f}, (placement_vec){10.5f, 10.0f, 21.5f, 1.0f});
    assert(!green());
    solids[0].present = FALSE;
    /* A wall through its box at mid-height, off its corners and centre: red. */
    stand(0, &wall, STRUCTURE, (placement_vec){10.2f, 0.0f, 22.0f, 1.0f}, (placement_vec){10.25f, 2.0f, 24.0f, 1.0f});
    assert(!green());
    solids[0].present = FALSE;
    /* Nothing within fifty metres: it keeps its last pose and colour. */
    assert(green());
    look(0.0f, 0.5f, 0.8660254f);
    assert(green() && posed(10.0f, 0.0f, 23.0f));
    look(0.0f, -1.6f, 3.0f);
    assert(green());
    /* Every reference taken was given back. */
    assert(body_counts[0] == 1 && body_counts[1] == 1 && entity_counts[0] == 1 && entity_counts[1] == 1);
    assert(!frees && !destroys);

    /* A click on the window over the preview, and half a second after the
     * window closes, is the window's. */
    assert(!placement_mouse(RI_MOUSE_LEFT_BUTTON_DOWN));
    window_captures = FALSE;
    frame();
    assert(!placement_mouse(RI_MOUSE_LEFT_BUTTON_DOWN));
    test_now += PLACEMENT_UI_SETTLE_MS;
    frame();

    /* The wheel turns the preview and stays out of the game; the camera no
     * longer turns it. */
    assert(placement_window(NULL, WM_MOUSEWHEEL, MAKEWPARAM(0, 2 * WHEEL_DELTA), 0) == 0);
    look(1.0f, -1.6f, 3.0f);
    frame();
    look(0.0f, -1.6f, 3.0f);
    frame();
    assert(fabsf(turn[0] + 2.0f * PLACEMENT_TURN_RADIANS) < 0.02f && turn[0] == placement_snap(turn[0]));
    /* Shown in the 1/256 turn the placement sends, truncation included. */
    assert((int)(turn[0] * (256.0f / 6.28318531f)) == -8);

    /* The left button places what the player saw: the heading as turned,
     * rather than the camera's that the game's update writes, with the
     * loadout slot in hand. It never reaches the game; other buttons and
     * moves do. */
    assert(placement_mouse(RI_MOUSE_LEFT_BUTTON_DOWN) && !places);
    frame();
    assert(places == 1 && placed_slot == 7 && placed_heading == placement_snap(-2.0f * PLACEMENT_TURN_RADIANS));
    assert(placement_mouse(RI_MOUSE_LEFT_BUTTON_UP) && !placement_mouse(RI_MOUSE_RIGHT_BUTTON_DOWN));
    assert(!placement_mouse(0));
    frame();
    assert(places == 1);

    /* Preview gone: the wheel and the left button are the game's again. */
    *(BYTE **)(manager + 0x2048) = NULL;
    frame();
    assert(!placement_mouse(RI_MOUSE_LEFT_BUTTON_DOWN));
    test_now += PLACEMENT_SHOWN_MS;
    assert(placement_window(NULL, WM_MOUSEWHEEL, MAKEWPARAM(0, WHEEL_DELTA), 0) == 77);

    /* The deck foundation: the camera ray finds its centre 32 m ahead, where
     * the ground rises along x, and the floor stands level on its highest
     * corner. */
    *(BYTE **)(manager + 0x2048) = (BYTE *)preview;
    *(int *)(manager + 0x2040) = 111;
    model[0] = (placement_vec){-7.6f, -2.25f, -7.69f, 1.0f};
    model[1] = (placement_vec){7.92f, 2.16f, 7.68f, 1.0f};
    slope = 0.1f;
    look(0.0f, -0.05f, 0.99875f);
    assert(green() && posed(10.0f, 0.782f, 20.0f + 32.0f * 0.99875f));
    /* The wheel turns the corners with the preview: a quarter turn. */
    assert(placement_window(NULL, WM_MOUSEWHEEL, MAKEWPARAM(0, (WORD)(SHORT)-1885), 0) == 0);
    assert(green() && close_to(pose()->y, 0.759f));
    /* Ground under every corner, but 3 m from the highest to the lowest: the
     * stilts, 2.25 m below the floor, do not reach it. */
    slope = 0.2f;
    assert(!green());
    /* A corner out of the model's height. */
    slope = 0.5f;
    assert(!green());
    /* Nothing within fifty metres: the last pose and colour stay. */
    look(0.0f, 0.5f, 0.8660254f);
    assert(!green());
    slope = 0.0f;
    look(0.0f, -0.05f, 0.99875f);
    assert(green());
    /* Only natural ground carries a foundation. */
    ground_matter = 27;
    assert(!green());
    ground_matter = 8;
    assert(green());
    ground_matter = 7;
    /* A rock may stand in its box, a wreck or a house may not; the trees and
     * the terrain are no entities. */
    stand(0, &rock, STATIC, (placement_vec){12.0f, 0.0f, 50.0f, 1.0f}, (placement_vec){13.0f, 1.0f, 51.0f, 1.0f});
    assert(green() && *(uint32_t *)(collider + 0x78) == 1);
    stand(0, &car, STATIC, (placement_vec){12.0f, 0.0f, 50.0f, 1.0f}, (placement_vec){13.0f, 1.0f, 51.0f, 1.0f});
    assert(!green());
    stand(0, &house, STRUCTURE, (placement_vec){12.0f, 0.0f, 50.0f, 1.0f}, (placement_vec){13.0f, 1.0f, 51.0f, 1.0f});
    assert(!green());
    stand(0, &tree, TREE, (placement_vec){12.0f, 0.0f, 50.0f, 1.0f}, (placement_vec){13.0f, 9.0f, 51.0f, 1.0f});
    assert(green());
    solids[0].present = FALSE;
    assert(body_counts[0] == 1 && body_counts[1] == 1 && entity_counts[0] == 1 && entity_counts[1] == 1);

    /* A wall on the deck, 10 m ahead: on the socket of its name nearest the
     * point aimed at, turned as the socket. */
    *(int *)(manager + 0x2040) = 132;
    model[0] = (placement_vec){-2.5f, 0.0f, -0.1f, 1.0f};
    model[1] = (placement_vec){2.5f, 3.0f, 0.1f, 1.0f};
    stand(1, &deck, PLACED, (placement_vec){2.5f, -0.5f, 22.5f, 1.0f}, (placement_vec){17.5f, 2.16f, 37.5f, 1.0f});
    *(placement_vec *)(camera + 0x40) = (placement_vec){10.0f, 6.0f, 20.0f, 1.0f};
    look(0.0f, -3.84f, 4.0f);
    assert(green() && posed(10.0f, 2.16f, 22.5f) && turn[0] == placement_snap(0.0f));
    look(0.0f, -3.84f, 16.0f);
    assert(green() && posed(10.0f, 2.16f, 37.5f) && close_to(fabsf(turn[0]), 3.14159265f));
    /* Its wheel does not turn it. */
    assert(placement_window(NULL, WM_MOUSEWHEEL, MAKEWPARAM(0, WHEEL_DELTA), 0) == 0);
    assert(green() && close_to(fabsf(turn[0]), 3.14159265f));
    /* A wreck where it would stand, beside the deck: red. */
    look(6.0f, -3.84f, 10.0f);
    assert(green() && posed(17.5f, 2.16f, 30.0f) && close_to(turn[0], -1.57079633f));
    stand(0, &car, STATIC, (placement_vec){17.3f, 2.2f, 28.0f, 1.0f}, (placement_vec){17.7f, 4.0f, 32.0f, 1.0f});
    assert(!green());
    solids[0].present = FALSE;
    /* Behind the player, the nearest socket is left out. */
    feet = (placement_vec){10.0f, 0.0f, 26.0f, 1.0f};
    look(0.0f, -3.84f, 5.0f);
    assert(green() && posed(2.5f, 2.16f, 30.0f));
    /* Beyond the server's thirty metres: red. */
    feet = (placement_vec){10.0f, 0.0f, -20.0f, 1.0f};
    look(0.0f, -3.84f, 4.0f);
    assert(!green() && posed(10.0f, 2.16f, 22.5f));
    feet = (placement_vec){10.0f, 0.0f, 20.0f, 1.0f};
    /* On the ground rather than the deck: red, where the camera aims. */
    look(0.0f, -6.0f, 1.5f);
    assert(!green() && posed(10.0f, 0.0f, 21.5f));
    /* A socket of the piece's own name is taken as it is. */
    *(int *)(manager + 0x2040) = 144;
    look(0.0f, -3.84f, 16.0f);
    socket_lookups = 0;
    assert(green() && posed(10.0f, 2.16f, 23.0f) && socket_lookups == 1);
    /* A shelter turns by quarter turns of the wheel. */
    *(int *)(manager + 0x2040) = 136;
    model[0] = (placement_vec){-2.5f, 0.0f, -2.5f, 1.0f};
    model[1] = (placement_vec){2.5f, 3.0f, 2.5f, 1.0f};
    look(0.0f, -3.84f, 10.0f);
    InterlockedExchange(&placement_wheel, 0);
    assert(green() && posed(10.0f, 2.16f, 30.0f) && turn[0] == placement_snap(0.0f));
    assert(placement_window(NULL, WM_MOUSEWHEEL, MAKEWPARAM(0, WHEEL_DELTA), 0) == 0);
    assert(green() && turn[0] == placement_snap(-1.57079633f));
    solids[1].present = FALSE;
    assert(body_counts[0] == 1 && body_counts[1] == 1 && entity_counts[0] == 1 && entity_counts[1] == 1);
    *(placement_vec *)(camera + 0x40) = (placement_vec){10.0f, 1.6f, 20.0f, 1.0f};

    *(int *)(manager + 0x2040) = 108;
    model[0] = (placement_vec){-0.5f, 0.0f, -0.5f, 1.0f};
    model[1] = (placement_vec){0.5f, 0.6f, 0.5f, 1.0f};
    look(0.0f, -1.6f, 3.0f);
    assert(green());

    /* Escape over the preview selects the fists again instead of opening the
     * menu: its press, repeats and release stay out of the game, and so do
     * the keys of another window. */
    {
        RAWKEYBOARD escape = {.MakeCode = 1, .Flags = RI_KEY_MAKE, .VKey = VK_ESCAPE};
        RAWKEYBOARD other = {.MakeCode = 0x11, .Flags = RI_KEY_MAKE, .VKey = 'W'};
        assert(!placement_key(RIM_INPUT, &other) && !placement_key(RIM_INPUTSINK, &escape));
        assert(placement_key(RIM_INPUT, &escape) && placement_key(RIM_INPUT, &escape) && !selects);
        places = 0;
        assert(placement_mouse(RI_MOUSE_LEFT_BUTTON_DOWN));
        frame();
        /* The click waits for the server to take the preview away. */
        assert(selects == 1 && !places);
        escape.Flags = RI_KEY_BREAK;
        assert(placement_key(RIM_INPUT, &escape));
        /* The server leaves it: the next Escape opens the menu, the click
         * places again a second later. */
        escape.Flags = RI_KEY_MAKE;
        assert(!placement_key(RIM_INPUT, &escape));
        escape.Flags = RI_KEY_BREAK;
        assert(!placement_key(RIM_INPUT, &escape));
        frame();
        assert(selects == 1);
        test_now += PLACEMENT_CANCEL_MS;
        assert(placement_mouse(RI_MOUSE_LEFT_BUTTON_DOWN));
        frame();
        assert(places == 1);
        /* The next preview has its own Escape. */
        *(int *)(manager + 0x2040) = 0;
        frame();
        assert(!placement_key(RIM_INPUT, &escape));
        *(int *)(manager + 0x2040) = 108;
        frame();
        escape.Flags = RI_KEY_MAKE;
        assert(placement_key(RIM_INPUT, &escape));
        frame();
        assert(selects == 2);
        /* Its release still stays out of the game once the preview is gone. */
        *(int *)(manager + 0x2040) = 0;
        frame();
        escape.Flags = RI_KEY_BREAK;
        assert(placement_key(RIM_INPUT, &escape) && !placement_key(RIM_INPUT, &escape));
        /* A window takes the input: Escape is the window's. */
        *(int *)(manager + 0x2040) = 108;
        window_captures = TRUE;
        frame();
        escape.Flags = RI_KEY_MAKE;
        assert(!placement_key(RIM_INPUT, &escape));
        window_captures = FALSE;
        /* Not the fists in hand: nothing is selected. */
        test_now += PLACEMENT_UI_SETTLE_MS;
        frame();
        *(uint32_t *)(client + 0xf690) = 1;
        assert(placement_key(RIM_INPUT, &escape));
        frame();
        assert(selects == 2);
        *(uint32_t *)(client + 0xf690) = 7;
        escape.Flags = RI_KEY_BREAK;
        assert(placement_key(RIM_INPUT, &escape));
    }

    assert(placement_restore() && !placement_enabled && stock(0) && stock(1));
    puts("Placement: Just Survive's rules for free objects, foundations and sockets, wheel, click, Escape, tint and "
         "guarded operands passed.");
    return 0;
}
