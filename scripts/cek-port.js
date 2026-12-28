const net = require('net');

// true jika ada program yang menjawab di host:port
function portAktif(port, host = '127.0.0.1') {
  return new Promise(resolve => {
    const socket = net.connect({ port, host });
    const selesai = aktif => {
      socket.destroy();
      resolve(aktif);
    };
    socket.setTimeout(1000, () => selesai(false));
    socket.once('connect', () => selesai(true));
    socket.once('error', () => selesai(false));
  });
}

module.exports = { portAktif };
