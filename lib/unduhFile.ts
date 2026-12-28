import axios from 'axios';

/** Unduh berkas dari API lewat browser. Melempar error jika server gagal membuatnya. */
export async function unduhFile(url: string, namaFile: string) {
  const { data } = await axios.get(url, { responseType: 'blob' });
  const objek = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = objek;
  link.download = namaFile;
  link.click();
  setTimeout(() => URL.revokeObjectURL(objek), 1000);
}
