import json
from ortools.sat.python import cp_model
from app import build_slots, SolveRequest, HARI_AKTIF, get_duration_slots, get_allowed_ruangan, is_dosen_available, covers_slot

with open("payload_dump.json") as f:
    payload = SolveRequest(**json.load(f))

slots = build_slots()
model = cp_model.CpModel()

processed_mata_kuliah = []
split_pairs = []

for mk in payload.mata_kuliah:
    if mk.sks == 6:
        idx1 = len(processed_mata_kuliah)
        mk1 = mk.model_copy()
        mk1.sks = 3
        processed_mata_kuliah.append(mk1)
        idx2 = len(processed_mata_kuliah)
        mk2 = mk.model_copy()
        mk2.sks = 3
        if mk2.kelas:
            mk2.kelas = f"{mk2.kelas}1"
        else:
            mk2.kelas = "1"
        processed_mata_kuliah.append(mk2)
        split_pairs.append((idx1, idx2))
    else:
        processed_mata_kuliah.append(mk)

mk_instances = list(enumerate(processed_mata_kuliah))

# Create a simplified Assignment class for diagnosis
class Assignment:
    def __init__(self, mk_index, mk, dosen, ruangan, hari, start_slot, duration_slots, var):
        self.mk_index = mk_index
        self.mk = mk
        self.dosen = dosen
        self.ruangan = ruangan
        self.hari = hari
        self.start_slot = start_slot
        self.duration_slots = duration_slots
        self.var = var

assignments = []

active_dosen_ids = {d.id for d in payload.dosen if d.status_aktif != 0}
dosen_map = {d.id: d for d in payload.dosen}
mk_to_dosen = {}
for dosen_id_str, mk_ids in payload.dosen_mata_kuliah_map.items():
    try:
        dosen_id = int(dosen_id_str)
    except ValueError:
        continue
    if dosen_id not in active_dosen_ids:
        continue
    dosen = dosen_map.get(dosen_id)
    if not dosen:
        continue
    for mk_id in mk_ids:
        mk_to_dosen.setdefault(mk_id, []).append(dosen)

for mk_index, mk in mk_instances:
    duration_slots = get_duration_slots(mk.sks)
    eligible_dosen = mk_to_dosen.get(mk.id, [])
    if not eligible_dosen:
        print(f"FAILED: No dosen for mk {mk.kode} {mk.kelas}")
        continue
    eligible_ruangan = get_allowed_ruangan(mk, payload.ruangan)
    if mk.tipe != "daring" and not eligible_ruangan:
        print(f"FAILED: No ruangan for mk {mk.kode} {mk.kelas} (needs {mk.jumlah_mahasiswa} cap, type {mk.tipe_ruangan})")
        continue

    mk_vars = []
    for hari in HARI_AKTIF:
        for start_slot in range(0, len(slots) - duration_slots + 1):
            start_min = slots[start_slot].start_min
            end_min = slots[start_slot + duration_slots - 1].end_min

            for dosen in eligible_dosen:
                if not is_dosen_available(payload.constraints, dosen.id, hari, start_min, end_min):
                    continue

                if mk.tipe == "daring":
                    var = model.NewBoolVar(f"mk_{mk.id}_idx{mk_index}_d{dosen.id}_{hari}_{start_slot}")
                    assignments.append(Assignment(mk_index, mk, dosen, None, hari, start_slot, duration_slots, var))
                    mk_vars.append(var)
                    continue

                for ruang in eligible_ruangan:
                    var = model.NewBoolVar(f"mk_{mk.id}_idx{mk_index}_d{dosen.id}_r{ruang.id}_{hari}_{start_slot}")
                    assignments.append(Assignment(mk_index, mk, dosen, ruang, hari, start_slot, duration_slots, var))
                    mk_vars.append(var)

    if not mk_vars:
        print(f"FAILED: No valid slots for mk {mk.kode} {mk.kelas}")
        continue
    model.AddExactlyOne(mk_vars)

# Add basic constraints incrementally to see what fails
solver = cp_model.CpSolver()
solver.parameters.max_time_in_seconds = 10.0
status = solver.Solve(model)
print("Base model status:", solver.StatusName(status))

# Pre-group assignments for efficient constraint generation
dosen_slot_vars = {}
ruang_slot_vars = {}
mk_start_times = {}

for mk_index, mk in mk_instances:
    mk_start_times[mk_index] = model.NewIntVar(0, 1000, f"time_{mk_index}")

for a in assignments:
    # Link absolute time to variable
    hari_idx = HARI_AKTIF.index(a.hari)
    abs_time = hari_idx * 100 + a.start_slot
    model.Add(mk_start_times[a.mk_index] == abs_time).OnlyEnforceIf(a.var)

    for offset in range(a.duration_slots):
        slot_idx = a.start_slot + offset
        
        # Group by Dosen
        d_key = (a.dosen.id, a.hari, slot_idx)
        if d_key not in dosen_slot_vars:
            dosen_slot_vars[d_key] = []
        dosen_slot_vars[d_key].append(a.var)
        
        # Group by Ruangan
        if a.ruangan:
            r_key = (a.ruangan.id, a.hari, slot_idx)
            if r_key not in ruang_slot_vars:
                ruang_slot_vars[r_key] = []
            ruang_slot_vars[r_key].append(a.var)

for vars_list in dosen_slot_vars.values():
    if len(vars_list) > 1:
        model.AddAtMostOne(vars_list)

for vars_list in ruang_slot_vars.values():
    if len(vars_list) > 1:
        model.AddAtMostOne(vars_list)

# SYMMETRY BREAKING
mk_groups = {}
for mk_index, mk in mk_instances:
    mk_groups.setdefault(mk.id, []).append(mk_index)
    
for mk_id, indices in mk_groups.items():
    if len(indices) > 1:
        for i in range(len(indices) - 1):
            model.Add(mk_start_times[indices[i]] <= mk_start_times[indices[i+1]])

solver.parameters.max_time_in_seconds = 10.0
status = solver.Solve(model)
print("With symmetry breaking:", solver.StatusName(status))


# 3. Split constraint diff days
for idx1, idx2 in split_pairs:
    for hari in HARI_AKTIF:
        vars_idx1_hari = [a.var for a in assignments if a.mk_index == idx1 and a.hari == hari]
        vars_idx2_hari = [a.var for a in assignments if a.mk_index == idx2 and a.hari == hari]
        if vars_idx1_hari or vars_idx2_hari:
            model.Add(sum(vars_idx1_hari) + sum(vars_idx2_hari) <= 1)
status = solver.Solve(model)
print("With split diff days constraint:", solver.StatusName(status))

# 4. Split constraint same dosen
for idx1, idx2 in split_pairs:
    dosen_ids = {a.dosen.id for a in assignments if a.mk_index in (idx1, idx2)}
    for d_id in dosen_ids:
        vars_idx1_dosen = [a.var for a in assignments if a.mk_index == idx1 and a.dosen.id == d_id]
        vars_idx2_dosen = [a.var for a in assignments if a.mk_index == idx2 and a.dosen.id == d_id]
        model.Add(sum(vars_idx1_dosen) == sum(vars_idx2_dosen))
status = solver.Solve(model)
print("With split same dosen constraint:", solver.StatusName(status))

if status == cp_model.INFEASIBLE:
    print("Finding conflict core...")
    # Add assumptions to find core
    model2 = cp_model.CpModel()
    # (simplification: we can't easily do assumptions here)
