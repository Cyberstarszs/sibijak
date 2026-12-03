-- Perbaiki tautan notifikasi lama yang sempat menunjuk ke /simak agar mengarah ke /portal/simak
UPDATE notifikasi
SET tautan = '/portal/simak'
WHERE tautan = '/simak';
