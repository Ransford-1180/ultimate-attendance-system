const QRCode = require("qrcode");

const url = "http://10.211.112.182:3000/attendance.html";

QRCode.toFile(
    "../qr_codes/attendance_qr.png",
    url,
    {
        color: {
            dark: "#000000",
            light: "#FFFFFF"
        },
        width: 500
    },
    function (err) {

        if (err) {
            console.log(err);
        } else {
            console.log("QR Code Generated Successfully");
        }

    }
);