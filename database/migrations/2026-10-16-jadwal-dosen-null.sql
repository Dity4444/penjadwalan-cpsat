-- Allow schedules to be generated before a lecturer is assigned to a course.
ALTER TABLE jadwal MODIFY COLUMN dosen_id INT NULL;
