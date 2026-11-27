# Security Specification — KaryaSync HR

## 1. Data Invariants
1. Setiap entitas karyawan, presensi, pengajuan cuti, dan catatan payroll wajib memiliki `authUid` yang terikat pada pengguna terverifikasi (`email_verified == true`) atau dikelola oleh Administrator HR yang sah.
2. Karyawan tidak dapat mengangkat perannya sendiri menjadi `manager` atau mengubah `dailyRate` miliknya sendiri di koleksi `employees` maupun `dailyRateSnapshot` pada dokumen `attendances`.
3. Pengajuan cuti (`leave_requests`) yang dibuat oleh karyawan wajib berstatus awal `menunggu`; hanya Administrator HR yang dapat mengubah status menjadi `disetujui` atau `ditolak`, dan status terminal tidak dapat diubah lagi oleh karyawan.
4. Dokumen `attendances` hanya boleh memiliki maksimal foto selfie ≤ 120 KB (`checkInPhoto` / `checkOutPhoto`) dan wajib menggunakan server timestamp `request.time`.
5. Data pribadi karyawan (`employees`) dan catatan gaji (`payroll_records`) diisolasi sehingga hanya pemilik data (`authUid == request.auth.uid`) atau Administrator HR yang dapat membaca maupun mendaftar (`list`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Write**: `POST /attendances/att_1` tanpa token auth (`request.auth == null`).
2. **Unverified Email Spoof**: `POST /employees/emp_1` dengan `email_verified: false` meski email sama dengan admin.
3. **Self-Privilege Escalation**: Karyawan biasa membuat `employees/{uid}` dengan `role: "manager"`.
4. **Ghost / Shadow Field Injection**: Menambahkan `isVerified: true` atau `bonus: 9999999` pada payload `attendances`.
5. **ID Poisoning Attack**: Menulis dokumen ke `/employees/<1500-char-junk-id>` dengan karakter non-alfanumerik (`../admin`).
6. **Self-Rate Tampering**: Karyawan mengubah `dailyRate` pada dokumen `employees` miliknya menjadi `9999999`.
7. **Self-Approval Leave Bypass**: Karyawan membuat `leave_requests` baru dengan `status: "disetujui"` langsung.
8. **Terminal State Re-open**: Karyawan mencoba mengubah `leave_requests` berstatus `disetujui` kembali ke `menunggu`.
9. **Client Timestamp Forgery**: Mengirim `createdAt` atau `updatedAt` mundur ke tahun 2020 (bukan `request.time`).
10. **Denial-of-Wallet Payload Bloat**: Mengirim `checkInPhoto` berukuran > 120.000 karakter ke `attendances`.
11. **Cross-Employee PII Read**: Karyawan A membaca (`get`) atau melakukan `list` seluruh koleksi `employees` milik Karyawan B.
12. **Unauthorized Payroll Mark-Paid**: Karyawan biasa mengubah `payroll_records` berstatus `belum_dibayar` menjadi `sudah_dibayar`.
