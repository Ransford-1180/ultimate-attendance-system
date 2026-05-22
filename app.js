const express = require("express");
const cors = require("cors");
const mysql = require("mysql2");
const path = require("path");
const PDFDocument = require("pdfkit");
const fs = require("fs");

const app = express();

// ===============================
// MIDDLEWARE
// ===============================
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "../public")));

// ===============================
// DATABASE
// ===============================
const db = mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "",
    database: "school_attendance"
});

db.connect((err) => {
    if (err) {
        console.log(err);
    } else {
        console.log("MySQL Connected Successfully");
    }
});

// ===============================
// HOME
// ===============================
app.get("/", (req, res) => {
    res.send("Ultimate Attendance System Running");
});

// ===============================
// FORCE LOGIN
// ===============================
app.get("/dashboard", (req, res) => {
    res.redirect("/login.html");
});

// ===============================
// REGISTER STAFF
// ===============================
app.post("/register", (req, res) => {

    const { fullname, staff_id } = req.body;

    if (!fullname || !staff_id) {
        return res.json({
            success: false,
            message: "Fill all fields"
        });
    }

    const sql = `
        INSERT INTO staff (fullname, staff_id)
        VALUES (?, ?)
    `;

    db.query(sql, [fullname, staff_id], (err) => {

        if (err) {
            return res.json({
                success: false,
                message: "Duplicate or Error"
            });
        }

        res.json({
            success: true,
            message: "Staff Added Successfully"
        });
    });
});

// ===============================
// GET STAFF
// ===============================
app.get("/staff", (req, res) => {

    db.query("SELECT * FROM staff ORDER BY fullname ASC", (err, result) => {
        if (err) return res.json([]);
        res.json(result);
    });

});

// ===============================
// DELETE STAFF
// ===============================
app.delete("/delete-staff/:id", (req, res) => {

    db.query(
        "DELETE FROM staff WHERE id=?",
        [req.params.id],
        (err) => {

            if (err) {
                return res.json({
                    success: false,
                    message: "Delete Failed"
                });
            }

            res.json({
                success: true,
                message: "Deleted Successfully"
            });

        }
    );

});

// ===============================
// CHECK IN
// ===============================
app.post("/checkin", (req, res) => {

    const { fullname, staff_id } = req.body;

    if (!fullname || !staff_id) {
        return res.json({
            success: false,
            message: "Select Teacher"
        });
    }

    const now = new Date();
    const today = now.toISOString().split("T")[0];

    const hour = now.getHours();
    const minute = now.getMinutes();

    // RULES
    let status = "Present";

    if (hour > 6 || (hour === 6 && minute > 55)) {
        status = "Late";
    }

    if (hour >= 9) {
        status = "Absent";
    }

    const checkSql = `
        SELECT * FROM attendance
        WHERE staff_id=? AND attendance_date=?
    `;

    db.query(checkSql, [staff_id, today], (err, result) => {

        if (err) {
            return res.json({
                success: false,
                message: "Database Error"
            });
        }

        if (result.length > 0) {
            return res.json({
                success: false,
                message: "Already Recorded Today"
            });
        }

        const insertSql = `
            INSERT INTO attendance
            (fullname, staff_id, check_in, attendance_date, status)
            VALUES (?, ?, ?, ?, ?)
        `;

        db.query(insertSql, [
            fullname,
            staff_id,
            now,
            today,
            status
        ], (err) => {

            if (err) {
                return res.json({
                    success: false,
                    message: "Failed"
                });
            }

            res.json({
                success: true,
                message: "Recorded Successfully",
                status
            });

        });

    });

});

// ===============================
// FILTER ATTENDANCE
// ===============================
app.get("/attendance", (req, res) => {

    const filter = req.query.filter;

    let sql = "";

    if (filter === "today") {
        sql = `SELECT * FROM attendance WHERE attendance_date = CURDATE() ORDER BY check_in DESC`;
    }
    else if (filter === "yesterday") {
        sql = `SELECT * FROM attendance WHERE attendance_date = CURDATE() - INTERVAL 1 DAY ORDER BY check_in DESC`;
    }
    else if (filter === "week") {
        sql = `SELECT * FROM attendance WHERE YEARWEEK(attendance_date,1)=YEARWEEK(CURDATE(),1) ORDER BY check_in DESC`;
    }
    else if (filter === "month") {
        sql = `SELECT * FROM attendance WHERE MONTH(attendance_date)=MONTH(CURDATE()) ORDER BY check_in DESC`;
    }
    else {
        sql = `SELECT * FROM attendance ORDER BY check_in DESC`;
    }

    db.query(sql, (err, result) => {
        if (err) return res.json([]);
        res.json(result);
    });

});

// ===============================
// CSV EXPORT
// ===============================
app.get("/export", (req, res) => {

    db.query("SELECT * FROM attendance", (err, results) => {

        if (err) return res.send("Error");

        let csv = "ID,Name,Staff ID,Date,Status\n";

        results.forEach(r => {
            csv += `${r.id},${r.fullname},${r.staff_id},${r.attendance_date},${r.status}\n`;
        });

        res.setHeader("Content-Type", "text/csv");
        res.attachment("attendance.csv");
        res.send(csv);

    });

});

// ===============================
// PREMIUM PDF REPORT
// ===============================
app.get("/pdf-report", (req, res) => {

    db.query("SELECT * FROM attendance ORDER BY check_in DESC", (err, results) => {

        if (err) return res.send("PDF Error");

        const doc = new PDFDocument({ margin: 30 });

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", "attachment; filename=attendance.pdf");

        doc.pipe(res);

        // ================= HEADER =================
        doc
        .fillColor("#007bff")
        .fontSize(22)
        .text("ULTIMATE ROYAL SCHOOL", { align: "center" });

        doc.moveDown(0.3);

        doc
        .fillColor("#333")
        .fontSize(14)
        .text("ATTENDANCE REPORT (PREMIUM)", { align: "center" });

        doc.moveDown();

        // ================= TABLE HEADER =================
        const tableTop = 120;

        doc
        .fillColor("white")
        .rect(30, tableTop, 530, 20)
        .fill("#007bff");

        doc.fillColor("white").fontSize(10);

        doc.text("ID", 35, tableTop + 5);
        doc.text("NAME", 80, tableTop + 5);
        doc.text("STAFF ID", 180, tableTop + 5);
        doc.text("DATE", 280, tableTop + 5);
        doc.text("STATUS", 420, tableTop + 5);

        let y = tableTop + 25;

        // ================= ROWS =================
        results.forEach((r, i) => {

            const color =
                r.status === "Present"
                ? "green"
                : r.status === "Late"
                ? "orange"
                : "red";

            doc.fillColor("#000");
            doc.fontSize(10);

            doc.text(r.id, 35, y);
            doc.text(r.fullname, 80, y);
            doc.text(r.staff_id, 180, y);
            doc.text(r.attendance_date, 280, y);

            doc.fillColor(color);
            doc.text(r.status, 420, y);

            y += 20;

            if (y > 700) {
                doc.addPage();
                y = 50;
            }

        });

        // ================= FOOTER =================
        doc.moveDown(2);

        doc
        .fillColor("#000")
        .fontSize(12)
        .font("Helvetica-Bold")
        .text("CREATED BY LORD SCRIVEN", {
            align: "center",
            underline: true
        });

        doc.end();

    });

});

// ===============================
// BACKUP
// ===============================
app.get("/backup", (req, res) => {

    db.query("SELECT * FROM attendance", (err, results) => {

        if (err) return res.send("Backup Failed");

        const file = path.join(__dirname, "backup.json");

        fs.writeFileSync(file, JSON.stringify(results, null, 2));

        res.download(file);

    });

});

// ===============================
// SERVER
// ===============================
app.listen(3000, "0.0.0.0", () => {
    console.log("Server Running On Port 3000");
}); 