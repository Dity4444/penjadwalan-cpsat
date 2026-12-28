"""
Script untuk membuat dokumentasi sistem PenjadwalanAI dalam format .docx
Jalankan: python generate_docs.py
"""

from docx import Document
from docx.shared import Pt, RGBColor, Inches, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
import datetime

doc = Document()

# ─── Utility Helpers ───────────────────────────────────────────────────────────

def set_cell_bg(cell, hex_color: str):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), hex_color)
    tcPr.append(shd)

def add_heading(doc, text, level=1, color_hex=None):
    h = doc.add_heading(text, level=level)
    if color_hex:
        for run in h.runs:
            run.font.color.rgb = RGBColor(
                int(color_hex[0:2], 16),
                int(color_hex[2:4], 16),
                int(color_hex[4:6], 16)
            )
    h.paragraph_format.space_before = Pt(14 if level == 1 else 10)
    h.paragraph_format.space_after = Pt(6)
    return h

def add_body(doc, text, bold=False, italic=False, color_hex=None):
    p = doc.add_paragraph()
    run = p.add_run(text)
    run.bold = bold
    run.italic = italic
    run.font.size = Pt(11)
    if color_hex:
        run.font.color.rgb = RGBColor(
            int(color_hex[0:2], 16),
            int(color_hex[2:4], 16),
            int(color_hex[4:6], 16)
        )
    p.paragraph_format.space_after = Pt(4)
    return p

def add_bullet(doc, text, bold_prefix=None):
    p = doc.add_paragraph(style='List Bullet')
    if bold_prefix:
        run_bold = p.add_run(bold_prefix)
        run_bold.bold = True
        run_bold.font.size = Pt(11)
        run_rest = p.add_run(text)
        run_rest.font.size = Pt(11)
    else:
        run = p.add_run(text)
        run.font.size = Pt(11)
    p.paragraph_format.space_after = Pt(2)
    return p

def add_code(doc, code_text):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(1)
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(4)
    run = p.add_run(code_text)
    run.font.name = 'Courier New'
    run.font.size = Pt(9)
    run.font.color.rgb = RGBColor(0x1A, 0x1A, 0x2E)
    shading_elm = OxmlElement('w:shd')
    shading_elm.set(qn('w:val'), 'clear')
    shading_elm.set(qn('w:color'), 'auto')
    shading_elm.set(qn('w:fill'), 'F3F4F6')
    p._p.get_or_add_pPr().append(shading_elm)
    return p

def add_table(doc, headers, rows, header_color='2D6A9F'):
    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    table.style = 'Table Grid'
    table.alignment = WD_TABLE_ALIGNMENT.LEFT

    # Header row
    hdr_cells = table.rows[0].cells
    for i, h in enumerate(headers):
        hdr_cells[i].text = h
        set_cell_bg(hdr_cells[i], header_color)
        for para in hdr_cells[i].paragraphs:
            for run in para.runs:
                run.bold = True
                run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
                run.font.size = Pt(10)
        hdr_cells[i].vertical_alignment = WD_ALIGN_VERTICAL.CENTER

    # Data rows
    for r_idx, row_data in enumerate(rows):
        row_cells = table.rows[r_idx + 1].cells
        bg = 'FFFFFF' if r_idx % 2 == 0 else 'EBF4FF'
        for c_idx, val in enumerate(row_data):
            row_cells[c_idx].text = str(val)
            set_cell_bg(row_cells[c_idx], bg)
            for para in row_cells[c_idx].paragraphs:
                for run in para.runs:
                    run.font.size = Pt(10)
    doc.add_paragraph()
    return table

# ─── HALAMAN JUDUL ─────────────────────────────────────────────────────────────

section = doc.sections[0]
section.page_width = Inches(8.27)
section.page_height = Inches(11.69)
section.left_margin = Inches(1.18)
section.right_margin = Inches(1.18)
section.top_margin = Inches(1.0)
section.bottom_margin = Inches(1.0)

title_p = doc.add_paragraph()
title_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
title_run = title_p.add_run('DOKUMENTASI SISTEM PENJADWALAN AI')
title_run.bold = True
title_run.font.size = Pt(20)
title_run.font.color.rgb = RGBColor(0x1A, 0x56, 0x9B)

sub_p = doc.add_paragraph()
sub_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
sub_run = sub_p.add_run('Sistem Penjadwalan Perkuliahan Berbasis OR-Tools (Constraint Programming)')
sub_run.font.size = Pt(13)
sub_run.italic = True
sub_run.font.color.rgb = RGBColor(0x55, 0x55, 0x55)

doc.add_paragraph()
date_p = doc.add_paragraph()
date_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
date_run = date_p.add_run(f'Digenerate: {datetime.datetime.now().strftime("%d %B %Y")}')
date_run.font.size = Pt(10)
date_run.font.color.rgb = RGBColor(0x88, 0x88, 0x88)

doc.add_page_break()

# ─── BAB 1: GAMBARAN UMUM SISTEM ──────────────────────────────────────────────

add_heading(doc, 'BAB 1 — GAMBARAN UMUM SISTEM', 1, '1A569B')

add_body(doc, 'Sistem PenjadwalanAI adalah aplikasi web full-stack untuk penjadwalan perkuliahan '
              'otomatis menggunakan kecerdasan buatan berbasis Constraint Programming (CP). '
              'Sistem dirancang untuk membantu program studi Informatika dalam menyusun jadwal '
              'perkuliahan yang memenuhi berbagai batasan (constraint) secara otomatis.')

add_heading(doc, '1.1 Stack Teknologi', 2, '2D6A9F')

add_table(doc,
    ['Layer', 'Teknologi', 'Fungsi'],
    [
        ['Framework Frontend', 'Next.js 13+ (React)', 'Halaman web interaktif'],
        ['Bahasa Pemrograman', 'TypeScript', 'Frontend & API Routes'],
        ['Styling', 'Tailwind CSS', 'Desain antarmuka'],
        ['HTTP Client', 'Axios', 'Komunikasi frontend ↔ API'],
        ['Database', 'MySQL', 'Penyimpanan data utama'],
        ['DB Driver', 'mysql2 (Node.js)', 'Koneksi pool ke MySQL'],
        ['AI Solver', 'OR-Tools CP-SAT (Google)', 'Penjadwalan otomatis'],
        ['Solver Service', 'Python + FastAPI', 'REST API untuk solver'],
        ['Solver Host', 'http://127.0.0.1:8001', 'Endpoint lokal solver'],
    ]
)

add_heading(doc, '1.2 Arsitektur Sistem', 2, '2D6A9F')

add_body(doc, 'Sistem menggunakan arsitektur monorepo dengan komunikasi antara Next.js dan '
              'Python solver melalui HTTP internal:')

add_code(doc,
'Browser (React TSX)\n'
'      ↕  axios (HTTP)\n'
'Next.js API Routes  (/api/generate-schedule)\n'
'      ↕  axios POST ke http://127.0.0.1:8001/solve\n'
'Python FastAPI Service  (python-ortools-service/app.py)\n'
'      ↕  OR-Tools CP-SAT Solver\n'
'Solusi Jadwal Optimal → disimpan ke MySQL'
)

add_heading(doc, '1.3 Struktur Direktori Utama', 2, '2D6A9F')

add_code(doc,
'PenjadwalanAI/\n'
'├── pages/\n'
'│   ├── api/                     ← Next.js API Routes (backend)\n'
'│   │   ├── generate-schedule.ts ← Endpoint pemicu AI scheduler\n'
'│   │   ├── mata-kuliah.ts       ← CRUD mata kuliah\n'
'│   │   ├── rekap-mk-pilihan.ts  ← Rekap MK pilihan\n'
'│   │   └── mk-pilihan-semester.ts\n'
'│   ├── jadwal.tsx               ← Halaman tampilan jadwal\n'
'│   ├── mata-kuliah.tsx          ← Halaman manajemen MK\n'
'│   └── rekap-mk-pilihan.tsx     ← Halaman rekap MK pilihan\n'
'├── lib/\n'
'│   ├── db.ts                    ← MySQL connection pool\n'
'│   ├── schedulingAI.ts          ← Class pemanggil solver Python\n'
'│   ├── rekapMkPilihan.ts        ← Logika rekap & helper types\n'
'│   └── types.ts                 ← Shared TypeScript types\n'
'├── python-ortools-service/\n'
'│   ├── app.py                   ← Solver utama (FastAPI + OR-Tools)\n'
'│   └── debug_solve.py           ← Skrip debug solver\n'
'└── database/\n'
'    └── test-insert.js           ← Skrip insert data uji coba'
)

doc.add_page_break()

# ─── BAB 2: AI SOLVER — OR-TOOLS ──────────────────────────────────────────────

add_heading(doc, 'BAB 2 — AI SOLVER (OR-TOOLS CP-SAT)', 1, '1A569B')

add_body(doc, 'Solver menggunakan Google OR-Tools CP-SAT (Constraint Programming — Satisfiability). '
              'Ini bukan Machine Learning, melainkan algoritma optimasi berbasis constraint yang '
              'menjamin solusi optimal dalam batas waktu tertentu.')

add_heading(doc, '2.1 Perbedaan CP-SAT vs Machine Learning', 2, '2D6A9F')

add_table(doc,
    ['Aspek', 'CP-SAT (OR-Tools)', 'Machine Learning'],
    [
        ['Cara kerja', 'Mencari solusi yang memenuhi semua aturan', 'Belajar dari data historis'],
        ['Perlu data latih?', 'TIDAK — cukup definisi constraint', 'YA — butuh banyak data jadwal'],
        ['Garansi constraint', 'DIJAMIN terpenuhi (hard constraint)', 'Tidak dijamin 100%'],
        ['Kecepatan', 'Cepat untuk skala kampus', 'Lambat saat training'],
        ['Dapat dijelaskan?', 'YA — setiap keputusan bisa ditelusuri', 'Sulit dijelaskan (black box)'],
        ['Cocok untuk skripsi?', '✓ Sangat cocok', 'Butuh banyak data & waktu'],
    ]
)

add_heading(doc, '2.2 Slot Waktu Perkuliahan', 2, '2D6A9F')

add_body(doc, 'Sistem menggunakan 12 slot waktu resmi per hari (masing-masing 50 menit), '
              'dengan dua jeda istirahat:')

add_table(doc,
    ['No', 'Jam Mulai', 'Jam Selesai', 'Keterangan'],
    [
        ['1', '07:00', '07:50', 'Slot 1'],
        ['2', '07:50', '08:40', 'Slot 2'],
        ['3', '08:40', '09:30', 'Slot 3'],
        ['4', '09:30', '10:20', 'Slot 4'],
        ['5', '10:20', '11:10', 'Slot 5'],
        ['6', '11:10', '12:00', 'Slot 6'],
        ['—', '12:00', '12:30', '⏸ Istirahat 1'],
        ['7', '12:30', '13:20', 'Slot 7'],
        ['8', '13:20', '14:10', 'Slot 8'],
        ['9', '14:10', '15:00', 'Slot 9'],
        ['—', '15:00', '15:30', '⏸ Istirahat 2'],
        ['10', '15:30', '16:20', 'Slot 10'],
        ['11', '16:20', '17:10', 'Slot 11'],
        ['12', '17:10', '18:00', 'Slot 12'],
    ]
)

add_body(doc, '⚠ Khusus Hari Jumat: Slot yang overlap dengan 11:30–13:00 dihilangkan '
              'untuk waktu Sholat Jumat.', italic=True, color_hex='B45309')

add_heading(doc, '2.3 Hari Aktif Perkuliahan', 2, '2D6A9F')
add_body(doc, 'Sistem hanya menjadwalkan kuliah pada 4 hari aktif:')
for hari in ['Senin', 'Rabu', 'Kamis', 'Jumat']:
    add_bullet(doc, hari)

add_heading(doc, '2.4 Alur Kerja Solver', 2, '2D6A9F')

steps = [
    ('1. Preprocessing', 'MK dengan 6 SKS dipecah menjadi 2 sesi (masing-masing 3 SKS) '
                         'yang harus dijadwalkan di hari berbeda.'),
    ('2. Pembuatan Variabel', 'Untuk setiap kombinasi (MK, Dosen, Ruangan, Hari, Slot) yang valid, '
                              'dibuat BoolVar: 1 = dipilih, 0 = tidak.'),
    ('3. Hard Constraints', 'Aturan wajib: satu MK = satu assignment, dosen tidak bentrok, '
                            'ruangan tidak bentrok, batas SKS dosen.'),
    ('4. Soft Constraints', 'Preferensi (tidak wajib): dosen mengajar di hari yang sama, '
                            'assignment dengan dosen & ruangan lengkap lebih diprioritaskan.'),
    ('5. Optimasi', 'CP-SAT Solver mencari kombinasi yang memaksimalkan total skor '
                    'dalam batas waktu 30 detik.'),
    ('6. Fallback Greedy', 'Jika solver tidak menemukan solusi (INFEASIBLE), '
                           'sistem beralih ke penjadwalan greedy satu per satu.'),
    ('7. Output', 'Jadwal disimpan ke tabel jadwal di MySQL.'),
]

for title, desc in steps:
    add_bullet(doc, f' {desc}', bold_prefix=title)

doc.add_page_break()

# ─── BAB 3: CONSTRAINT (ATURAN PENJADWALAN) ───────────────────────────────────

add_heading(doc, 'BAB 3 — CONSTRAINT (ATURAN PENJADWALAN)', 1, '1A569B')

add_heading(doc, '3.1 Hard Constraint (Wajib Dipenuhi)', 2, '2D6A9F')

add_body(doc, 'Constraint ini TIDAK BOLEH dilanggar. Solver akan menolak solusi yang melanggarnya:')

add_table(doc,
    ['No', 'Constraint', 'Penjelasan'],
    [
        ['H1', 'Satu assignment per MK', 'Setiap MK harus mendapat tepat 1 slot waktu'],
        ['H2', 'No dosen bentrok', 'Dosen tidak bisa mengajar 2 MK di slot yang sama'],
        ['H3', 'No ruangan bentrok', 'Ruangan tidak bisa dipakai 2 MK di slot yang sama'],
        ['H4', 'Batas SKS dosen', 'Total SKS yang diampu tidak melebihi max_sks dosen'],
        ['H6', 'Kapasitas ruangan', 'Ruangan harus muat jumlah mahasiswa (toleransi 5 mhs)'],
        ['H7', 'Tipe ruangan sesuai', 'MK Lab harus di ruangan Lab; Kelas di ruangan Kelas'],
        ['H8', 'Slot kontinu', 'SKS MK tidak boleh terpotong jeda istirahat'],
        ['H9', 'Split sesi beda hari', 'Sesi 1 dan Sesi 2 MK 6-SKS harus di hari berbeda'],
        ['H10', 'Split sesi dosen sama', 'Sesi 1 dan Sesi 2 MK 6-SKS harus diajar dosen yang sama'],
        ['H11', 'Constraint dosen manual', 'Waktu tidak tersedia dosen (dari tabel constraint_dosen)'],
    ]
)

add_heading(doc, '3.2 Soft Constraint (Preferensi — Boleh Dilanggar)', 2, '2D6A9F')

add_body(doc, 'Constraint ini diimplementasikan sebagai bobot dalam objective function. '
              'Solver akan mengusahakan terpenuhinya, tapi bisa dilanggar jika tidak ada pilihan lain:')

add_table(doc,
    ['No', 'Preferensi', 'Bobot', 'Keterangan'],
    [
        ['S1', 'Assignment lengkap (dosen + ruangan)', '+1000 poin', 'Prioritas utama'],
        ['S2', 'Dosen valid (bukan dummy)', '+500 poin', 'Hindari slot tanpa dosen'],
        ['S3', 'Ruangan tersedia (luring)', '+100 poin', 'Hindari luring tanpa ruangan'],
        ['S4', 'Dosen mengajar di hari yang sama', '+300 poin/sesi', 'Kluster hari per dosen'],
        ['S5', 'Penalti hari mengajar ekstra', '-400 poin/hari', 'Kurangi penyebaran hari dosen'],
    ]
)

add_heading(doc, '3.3 Bagaimana Soft Constraint Kluster Hari Dosen Bekerja', 2, '2D6A9F')

add_body(doc, 'Ini adalah soft constraint yang baru ditambahkan untuk membuat jadwal menyerupai '
              'jadwal manual, di mana dosen biasanya mengajar di hari-hari yang sama/terkumpul:')

add_code(doc,
'# Contoh ilustrasi:\n'
'\n'
'Dosen A mengajar 3 MK:\n'
'\n'
'✓ BAGUS (semua di 1 hari):\n'
'   Senin: MK1 + MK2 + MK3\n'
'   → Reward: +300 × 3 sesi = +900\n'
'   → Penalti hari ekstra: 0 (hanya 1 hari)\n'
'   → NET: +900\n'
'\n'
'✗ KURANG BAIK (menyebar ke 3 hari):\n'
'   Senin: MK1, Rabu: MK2, Kamis: MK3\n'
'   → Reward: +300 × 3 = +900\n'
'   → Penalti: -400 × 2 hari ekstra = -800\n'
'   → NET: +100 (lebih rendah → solver menghindari ini)'
)

doc.add_page_break()

# ─── BAB 4: REKAP MK PILIHAN ──────────────────────────────────────────────────

add_heading(doc, 'BAB 4 — REKAP MATA KULIAH PILIHAN', 1, '1A569B')

add_body(doc, 'Halaman Rekap MK Pilihan digunakan untuk merekap mahasiswa yang mengambil '
              'jalur arus cepat vs arus normal pada mata kuliah pilihan.')

add_heading(doc, '4.1 Konsep Arus Normal vs Arus Cepat', 2, '2D6A9F')

add_table(doc,
    ['Konsep', 'Penjelasan'],
    [
        ['Arus Normal', 'Mahasiswa yang mengambil MK pilihan sesuai jadwal reguler (kiri tabel)'],
        ['Arus Cepat', 'Mahasiswa IPK > 3.5 yang sudah mengambil MK pilihan lebih awal (kanan tabel)'],
        ['Input A–G', 'Jumlah mahasiswa arus cepat per kelas yang sudah ambil MK percepatan'],
        ['Total Aktif', 'Jumlah mahasiswa eligible untuk MK ini (dari data IPK > 3.5 per semester)'],
        ['Arus Cepat (baris)', 'Sum kolom A+B+C+D+E+F+G = total yang sudah ambil MK percepatan'],
        ['Arus Normal (baris)', 'Total Aktif − Arus Cepat = sisa yang dijadwalkan kelas reguler'],
    ]
)

add_heading(doc, '4.2 Semester Arus Cepat', 2, '2D6A9F')

add_body(doc, 'Setiap MK Pilihan dapat memiliki setting "Semester Arus Cepat" — semester di mana '
              'MK tersebut ditawarkan lebih awal kepada mahasiswa IPK > 3.5:')

add_bullet(doc, 'Disimpan di tabel mk_pilihan_semester (mata_kuliah_id → semester)')
add_bullet(doc, 'Jika diset: Total Aktif = jumlah mahasiswa IPK > 3.5 di semester tersebut')
add_bullet(doc, 'Jika belum diset: Total Aktif menggunakan data peminat default')
add_bullet(doc, 'Dapat diubah langsung dari dropdown di header kolom rekap')
add_bullet(doc, 'Juga dapat diset dari halaman Mata Kuliah saat tambah/edit MK Pilihan')

add_heading(doc, '4.3 Alur Data Rekap', 2, '2D6A9F')

add_code(doc,
'API: GET /api/rekap-mk-pilihan\n'
'  → Ambil semua MK dari semester penawaran\n'
'  → JOIN dengan mk_pilihan_semester (semester_arus_cepat)\n'
'  → Hitung jumlah_per_semester (semua mahasiswa)\n'
'  → Hitung jumlah_ipk_tinggi_per_semester (IPK > 3.5)\n'
'  → Kembalikan data rekap lengkap\n'
'\n'
'Komponen: rekap-mk-pilihan.tsx\n'
'  → getCourseActiveCount(course):\n'
'       if is_pilihan and semester_arus_cepat:\n'
'           return jumlahIpkTinggiPerSemester[semester_arus_cepat]\n'
'       else if is_pilihan:\n'
'           return jumlah_aktif_pilihan\n'
'       else:\n'
'           return jumlahPerSemester[course.semester]'
)

doc.add_page_break()

# ─── BAB 5: DATABASE SCHEMA ───────────────────────────────────────────────────

add_heading(doc, 'BAB 5 — SKEMA DATABASE (MySQL)', 1, '1A569B')

add_heading(doc, '5.1 Tabel Utama', 2, '2D6A9F')

add_table(doc,
    ['Tabel', 'Fungsi Utama', 'Kolom Kunci'],
    [
        ['mata_kuliah', 'Data master semua MK', 'id, nama, kode, sks, tipe, semester, is_pilihan'],
        ['dosen', 'Data dosen pengampu', 'id, nama, id_dosen, max_sks, min_sks, status_aktif'],
        ['ruangan', 'Data ruangan/laboratorium', 'id, nama, kode, kapasitas, tipe'],
        ['jadwal', 'Hasil jadwal yang digenerate AI', 'mata_kuliah_id, dosen_id, ruangan_id, hari, jam_mulai, jam_selesai, kelas'],
        ['constraint_dosen', 'Waktu tidak tersedia dosen', 'dosen_id, hari, jam_mulai, jam_selesai'],
        ['semester_akademik', 'Data semester aktif', 'tahun_ajaran, semester'],
        ['mata_kuliah_penawaran', 'MK yang dibuka per semester', 'mata_kuliah_id, semester_akademik_id'],
        ['mk_pilihan_semester', 'Semester arus cepat per MK pilihan', 'mata_kuliah_id, semester'],
        ['mata_kuliah_dosen', 'Relasi many-to-many MK ↔ Dosen', 'mata_kuliah_id, dosen_id'],
        ['dosen_ruangan', 'Preferensi ruangan per dosen', 'dosen_id, ruangan_id'],
    ]
)

add_heading(doc, '5.2 Relasi Antar Tabel', 2, '2D6A9F')

add_code(doc,
'mata_kuliah (1) ──< mata_kuliah_dosen >── (N) dosen\n'
'mata_kuliah (1) ──< mata_kuliah_penawaran >── (1) semester_akademik\n'
'mata_kuliah (1) ── (0,1) mk_pilihan_semester\n'
'dosen (1) ──< dosen_ruangan >── (N) ruangan\n'
'dosen (1) ──< constraint_dosen\n'
'mata_kuliah + dosen + ruangan ──> jadwal'
)

doc.add_page_break()

# ─── BAB 6: API ROUTES ────────────────────────────────────────────────────────

add_heading(doc, 'BAB 6 — API ROUTES (NEXT.JS)', 1, '1A569B')

add_body(doc, 'Semua API ada di folder pages/api/. Menggunakan pattern Next.js API Routes '
              'dengan raw SQL query ke MySQL (tidak menggunakan ORM):')

add_table(doc,
    ['Endpoint', 'Method', 'Fungsi'],
    [
        ['/api/generate-schedule', 'POST', 'Trigger AI solver, simpan hasil ke jadwal'],
        ['/api/mata-kuliah', 'GET/POST/PUT/DELETE', 'CRUD mata kuliah + semester_arus_cepat'],
        ['/api/rekap-mk-pilihan', 'GET/PUT', 'Ambil/simpan data rekap MK pilihan'],
        ['/api/mk-pilihan-semester', 'GET/POST/DELETE', 'Kelola semester arus cepat per MK'],
        ['/api/jadwal', 'GET', 'Ambil data jadwal hasil generate'],
        ['/api/dosen', 'GET/POST/PUT/DELETE', 'CRUD data dosen'],
        ['/api/ruangan', 'GET/POST/PUT/DELETE', 'CRUD data ruangan'],
        ['/api/semester-penawaran', 'GET/POST', 'Kelola MK yang dibuka per semester'],
        ['/api/constraint-dosen', 'GET/POST/DELETE', 'Kelola constraint waktu dosen'],
    ]
)

add_heading(doc, '6.1 Pattern Defensive Query (Fallback JOIN)', 2, '2D6A9F')

add_body(doc, 'Beberapa API menggunakan pattern fallback: coba query dengan JOIN dulu, '
              'jika error (kolom/tabel belum ada di DB lama) fallback ke query tanpa JOIN:')

add_code(doc,
'try {\n'
'  // Query lengkap dengan LEFT JOIN mk_pilihan_semester\n'
'  const rows = await pool.query(`\n'
'    SELECT mk.*, mks.semester AS semester_arus_cepat\n'
'    FROM mata_kuliah mk\n'
'    LEFT JOIN mk_pilihan_semester mks ON mks.mata_kuliah_id = mk.id\n'
'  `);\n'
'  return rows;\n'
'} catch (err) {\n'
'  // Fallback jika tabel mk_pilihan_semester belum ada\n'
'  const rows = await pool.query(`SELECT * FROM mata_kuliah`);\n'
'  return rows.map(r => ({ ...r, semester_arus_cepat: null }));\n'
'}'
)

doc.add_page_break()

# ─── BAB 7: CARA MENJALANKAN SISTEM ───────────────────────────────────────────

add_heading(doc, 'BAB 7 — CARA MENJALANKAN SISTEM', 1, '1A569B')

add_heading(doc, '7.1 Prasyarat', 2, '2D6A9F')

add_bullet(doc, 'Node.js (v18+) dan npm/pnpm terinstall')
add_bullet(doc, 'Python 3.9+ dengan virtual environment (.venv)')
add_bullet(doc, 'MySQL Server berjalan (port 3306)')
add_bullet(doc, 'Database sudah dibuat dan diisi data awal')

add_heading(doc, '7.2 Menjalankan Next.js (Frontend + API)', 2, '2D6A9F')

add_code(doc,
'# Masuk ke direktori proyek Next.js\n'
'cd d:\\01 Skripsiyy\\PenjadwalanAI\\PenjadwalanAI\n'
'\n'
'# Install dependencies (pertama kali)\n'
'npm install\n'
'\n'
'# Jalankan server development\n'
'npm run dev\n'
'\n'
'# Aplikasi berjalan di: http://localhost:3000'
)

add_heading(doc, '7.3 Menjalankan Python Solver Service', 2, '2D6A9F')

add_code(doc,
'# Masuk ke direktori solver\n'
'cd d:\\01 Skripsiyy\\PenjadwalanAI\\PenjadwalanAI\\python-ortools-service\n'
'\n'
'# Aktifkan virtual environment\n'
'd:\\01 Skripsiyy\\PenjadwalanAI\\.venv\\Scripts\\activate\n'
'\n'
'# Jalankan solver service\n'
'python app.py\n'
'\n'
'# Solver berjalan di: http://127.0.0.1:8001\n'
'# Endpoint: POST http://127.0.0.1:8001/solve'
)

add_heading(doc, '7.4 Generate Jadwal', 2, '2D6A9F')

add_body(doc, 'Pastikan kedua service (Next.js dan Python Solver) berjalan bersamaan, '
              'lalu dari halaman web:')
add_bullet(doc, 'Buka http://localhost:3000')
add_bullet(doc, 'Pastikan data Mata Kuliah, Dosen, Ruangan sudah terisi')
add_bullet(doc, 'Buka halaman "Set Jadwal" → pilih MK yang akan dijadwalkan')
add_bullet(doc, 'Klik tombol "Generate Jadwal"')
add_bullet(doc, 'Hasil jadwal tampil di halaman "Jadwal"')

doc.add_page_break()

# ─── BAB 8: PARAMETER TUNING AI ───────────────────────────────────────────────

add_heading(doc, 'BAB 8 — PARAMETER TUNING AI SOLVER', 1, '1A569B')

add_body(doc, 'Parameter berikut dapat diubah di file python-ortools-service/app.py '
              'untuk menyesuaikan perilaku solver:')

add_heading(doc, '8.1 Parameter Global', 2, '2D6A9F')

add_table(doc,
    ['Variabel', 'Default', 'Lokasi (baris ~)', 'Efek jika diubah'],
    [
        ['max_time_in_seconds', '30.0', 'Baris 768', 'Tambah waktu → solusi lebih optimal, tapi lebih lambat'],
        ['num_search_workers', '8', 'Baris 769', 'Lebih banyak core CPU digunakan'],
        ['HARI_AKTIF', "['Senin','Rabu','Kamis','Jumat']", 'Baris 9', 'Hari kuliah aktif'],
        ['TOLERANCE (kapasitas)', '5', 'Baris 219', 'Toleransi kelebihan mahasiswa di ruangan'],
    ]
)

add_heading(doc, '8.2 Parameter Soft Constraint', 2, '2D6A9F')

add_table(doc,
    ['Variabel', 'Default', 'Lokasi (baris ~)', 'Efek'],
    [
        ['BONUS_SAME_DAY', '300', 'Baris ~760', 'Reward per sesi jika dosen ngajar di hari sama'],
        ['PENALTY_EXTRA_DAY', '400', 'Baris ~761', 'Penalti per hari ekstra mengajar dosen'],
    ]
)

add_body(doc, '💡 Tips Eksperimen untuk Skripsi:', bold=True, color_hex='065F46')
add_bullet(doc, 'Coba BONUS_SAME_DAY = 100, 300, 500 → lihat pengaruh ke distribusi hari dosen')
add_bullet(doc, 'Coba PENALTY_EXTRA_DAY = 200, 400, 600 → seberapa kuat "dipaksa" 1 hari')
add_bullet(doc, 'Ukur dengan metrik: rata-rata hari mengajar per dosen sebelum vs sesudah')
add_bullet(doc, 'Bandingkan output AI dengan jadwal manual menggunakan similarity score')

add_heading(doc, '8.3 Menambahkan Soft Constraint Baru', 2, '2D6A9F')

add_body(doc, 'Untuk menambahkan preferensi baru, tambahkan ke bagian objective_terms '
              'di fungsi solve() sebelum baris model.Maximize():')

add_code(doc,
'# Contoh: Preferensi MK semester awal (1-2) di pagi hari (slot 0-2 = 07:00-09:30)\n'
'BONUS_PAGI_SEMESTER_AWAL = 200\n'
'for a in assignments:\n'
'    if a.mk.semester <= 2 and a.start_slot <= 2:\n'
'        objective_terms.append(a.var * BONUS_PAGI_SEMESTER_AWAL)\n'
'\n'
'# Contoh: Hindari jadwal terlalu sore (slot 10-11 = 16:20-18:00)\n'
'PENALTY_TERLALU_SORE = 150\n'
'for a in assignments:\n'
'    if a.start_slot >= 10:\n'
'        objective_terms.append(a.var * (-PENALTY_TERLALU_SORE))'
)

doc.add_page_break()

# ─── BAB 9: TROUBLESHOOTING ────────────────────────────────────────────────────

add_heading(doc, 'BAB 9 — TROUBLESHOOTING', 1, '1A569B')

add_table(doc,
    ['Masalah', 'Penyebab', 'Solusi'],
    [
        ['Solver tidak bisa diakses',
         'Python service tidak berjalan',
         'Jalankan: python app.py di folder python-ortools-service'],
        ['Status INFEASIBLE',
         'Terlalu banyak constraint ketat atau ruangan/slot tidak cukup',
         'Kurangi constraint, tambah ruangan, atau perbesar TOLERANCE'],
        ['Status PARTIAL',
         'Beberapa MK tidak bisa dijadwalkan (slot penuh)',
         'Lihat warning di response — ada MK yang perlu slot tambahan'],
        ['Jadwal menyebar ke banyak hari',
         'PENALTY_EXTRA_DAY terlalu kecil',
         'Naikkan PENALTY_EXTRA_DAY di app.py'],
        ['TypeScript error saat compile',
         'Type tidak cocok di file .tsx/.ts',
         'Jalankan: npx tsc --noEmit untuk melihat error'],
        ['mysql2 connection error',
         'MySQL tidak berjalan atau kredensial salah',
         'Cek file .env.local atau db.ts untuk konfigurasi koneksi'],
        ['MK Pilihan tidak muncul di rekap',
         'is_pilihan = 0 di database',
         'Edit MK di halaman Mata Kuliah, set Kategori = Pilihan'],
    ]
)

doc.add_page_break()

# ─── BAB 10: RINGKASAN ALUR LENGKAP ───────────────────────────────────────────

add_heading(doc, 'BAB 10 — RINGKASAN ALUR KERJA LENGKAP', 1, '1A569B')

add_code(doc,
'=== ALUR KERJA SISTEM PENJADWALAN AI ===\n'
'\n'
'[ADMIN] Input Data:\n'
'  1. Tambah/edit Dosen (nama, max SKS, constraint waktu tidak tersedia)\n'
'  2. Tambah/edit Ruangan (kapasitas, tipe: Kelas/Lab)\n'
'  3. Tambah/edit Mata Kuliah (SKS, tipe: luring/daring/bauran, dosen pengampu)\n'
'  4. Set Mata Kuliah Pilihan → semester arus cepat (opsional)\n'
'\n'
'[REKAP MK PILIHAN]:\n'
'  5. Admin isi jumlah mahasiswa arus cepat per kelas (A-G)\n'
'  6. Sistem hitung otomatis: Aktif, Arus Cepat, Arus Normal\n'
'\n'
'[SET JADWAL]:\n'
'  7. Admin pilih MK yang akan dijadwalkan semester ini\n'
'  8. Sistem simpan ke mata_kuliah_penawaran\n'
'\n'
'[GENERATE JADWAL]:\n'
'  9. Admin klik "Generate Jadwal"\n'
' 10. Next.js API kirim data ke Python Solver (POST /solve)\n'
' 11. OR-Tools CP-SAT solver mencari solusi optimal (max 30 detik)\n'
' 12. Jika INFEASIBLE → Greedy Fallback\n'
' 13. Hasil jadwal disimpan ke tabel jadwal di MySQL\n'
' 14. Admin lihat & edit jadwal di halaman Jadwal\n'
'\n'
'[EVALUASI (untuk Skripsi)]:\n'
' 15. Hitung metrik: % MK terjadwal, rata-rata hari mengajar/dosen\n'
' 16. Bandingkan dengan jadwal manual menggunakan similarity score\n'
' 17. Laporkan hasil eksperimen dengan variasi parameter bobot'
)

doc.add_paragraph()
add_body(doc, '— Akhir Dokumentasi —', italic=True, color_hex='888888')

# ─── SIMPAN FILE ───────────────────────────────────────────────────────────────

output_path = r'd:\01 Skripsiyy\PenjadwalanAI\Dokumentasi_Sistem_PenjadwalanAI.docx'
doc.save(output_path)
print(f'✅ File berhasil dibuat: {output_path}')
