// Address of the assistant server (server.js hosted on Render).
// Leave empty ('') when you run the site locally with start.bat.
// Example: window.PULSECARE_API = 'https://pulsecare-api.onrender.com';
window.PULSECARE_API = '';

// Address of the Google Apps Script login database (the Web app URL ending with /exec).
// Leave empty ('') to use simple local profiles (no accounts).
// Example: window.PULSECARE_AUTH = 'https://script.google.com/macros/s/XXXXXXXX/exec';
window.PULSECARE_AUTH = '';

// Which sections this website shows:
//   'both'   = everything (heart rate + blood oxygen)
//   'heart'  = heart-rate project only (Pulse Sensor)
//   'oxygen' = blood-oxygen project only (MAX30102)
// You can also test with  ?mode=heart  or  ?mode=oxygen  at the end of the link.
window.PULSECARE_MODE = 'both';

// Where the readings come from:
//   'demo'  = simulated numbers (default)
//   'usb'   = Arduino connected with a USB cable (Chrome / Edge on a computer)
//   'cloud' = ESP8266 sending through the Google Sheet
window.PULSECARE_SOURCE = 'demo';
