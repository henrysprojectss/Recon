import PDFDocument from "pdfkit";
import QRCode from "qrcode";
export async function certificate(
  run,
  report,
  sender,
  demo,
  individual = false,
) {
  if (!report.rows.length || report.matched !== report.rows.length)
    throw Error(
      "Every payment must match before downloading an audit certificate.",
    );
  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    info: { Title: "RECON payroll audit" },
  });
  const chunks = [];
  doc.on("data", (chunk) => chunks.push(chunk));
  const output = new Promise((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  doc.font(
    "node_modules/@fontsource/manrope/files/manrope-latin-400-normal.woff",
  );
  const text = (str, x, y, size = 10, color = "#201b39") =>
    doc.fillColor(color).fontSize(size).text(str, x, y, { lineBreak: false });
  const groups = [...Map.groupBy(report.rows, (r) => r.hash)];
  const issued = new Date().toISOString();
  for (const [i, [hash, rows]] of groups.entries()) {
    if (i) doc.addPage();
    doc.rect(0, 0, doc.page.width, doc.page.height).fill("#ffffff");
    doc.rect(0, 0, 595, 180).fill("#100f1d");
    text("R E C O N     /     PAYROLL AUDIT", 36, 30, 11, "#c9bcff");
    text(demo ? "SIMULATION ONLY" : "STELLAR TESTNET", 438, 30, 10, "#d3c7ff");
    text(
      individual ? "Payment receipt" : "Payment certificate",
      36,
      55,
      29,
      "#ffffff",
    );
    text(
      individual
        ? "Confirmed " + new Date(report.rows[0].time).toISOString()
        : run.payroll.slice(0, 55),
      36,
      105,
      13,
      "#dcd5ff",
    );
    text(
      report.matched +
        " matched   /   " +
        (run.cents / 100).toFixed(2) +
        " USDC total",
      36,
      136,
      13,
      "white",
    );
    text("Issued " + issued, 36, 200);
    text("Sender   " + (demo ? "Simulated wallet" : sender), 36, 220);
    text(
      "Batch " +
        (i + 1) +
        " of " +
        groups.length +
        "    /    " +
        (rows.reduce((n, r) => n + r.cents, 0) / 100).toFixed(2) +
        " USDC",
      36,
      260,
      16,
    );
    text(hash, 36, 294, 9);
    if (!demo) {
      const url =
        "https://horizon-testnet.stellar.org/transactions/" +
        hash +
        "/operations";
      const qr = await QRCode.toBuffer(url, { margin: 4, width: 360 });
      doc.image(qr, 448, 240, { width: 108 });
      doc.link(448, 240, 108, 108, url);
      text("Scan for Stellar evidence", 445, 349, 9);
    } else text("Local records only. No Stellar transfers.", 36, 317);
    rows.forEach((r, j) => {
      const y = 380 + j * 53;
      doc.moveTo(36, y).lineTo(559, y).strokeColor("#e4e0ee").stroke();
      text(
        r.name,
        36,
        y + 6,
        Math.min(
          10,
          (10 * 385) / Math.max(1, doc.fontSize(10).widthOfString(r.name)),
        ),
      );
      text(r.ref, 36, y + 21, 8);
      text(r.wallet, 36, y + 33, 8, "#625882");
      text((r.cents / 100).toFixed(2) + " USDC", 440, y + 7, 11);
    });
    text(
      "RECON verification snapshot. Names and references come from the supplied CSV.",
      36,
      786,
      10,
    );
    text((individual ? "Reference " : "Report ") + run.id, 36, 804, 8);
  }
  doc.end();
  return output;
}
