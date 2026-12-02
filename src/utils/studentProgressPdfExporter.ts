import { jsPDF } from 'jspdf';
import type { StudentProgressPdfReportData } from './academyLogic';

export interface PdfExportExecutionResult {
  fileName: string;
  reportId: string;
  pageCount: number;
  pdfDataUri: string;
  exportedAtIso: string;
}

/**
 * Generates and downloads a high-quality A4 PDF report for the Student Progress
 * dashboard visualization, including both Recharts analytics charts and the
 * complete 30-Parah (Juz 1-30) completion map status for the student.
 */
export function generateAndDownloadStudentProgressPdf(
  report: StudentProgressPdfReportData
): PdfExportExecutionResult {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 210;
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  let y = 12;

  // =========================================================================
  // 1. OFFICIAL ACADEMY HEADER BANNER
  // =========================================================================
  doc.setFillColor(13, 148, 136); // Teal-600 (#0d9488)
  doc.roundedRect(margin, y, contentWidth, 24, 3, 3, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('NOORLY GLOBAL QURAN ACADEMY', margin + 5, y + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    'Official Student Progress Dashboard & 30-Parah (Juz) Mastery Report',
    margin + 5,
    y + 14
  );
  doc.text(
    `Student: ${report.studentName}  |  Track: ${report.course}  |  Tutor: ${report.tutor}`,
    margin + 5,
    y + 20
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(`Report ID: ${report.reportId}`, pageWidth - margin - 5, y + 8, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.text(`Issued: ${report.generatedAt}`, pageWidth - margin - 5, y + 14, {
    align: 'right',
  });
  doc.text(`Attendance: ${report.attendance}`, pageWidth - margin - 5, y + 20, {
    align: 'right',
  });

  y += 29;

  // =========================================================================
  // 2. EXECUTIVE KPI SUMMARY STRIP (4 CARDS)
  // =========================================================================
  const kpiGap = 3.5;
  const kpiWidth = (contentWidth - kpiGap * 3) / 4;
  const kpiHeight = 19;

  const kpis = [
    {
      label: '30-PARAH MASTERY',
      value: `${report.completedParahs} / 30 Juz (${report.completionPercentage}%)`,
      sub: `Active: Juz ${report.inProgressParah} (${report.remainingParahs} Left)`,
      bg: [240, 253, 250] as [number, number, number],
      border: [153, 246, 228] as [number, number, number],
      accent: [15, 118, 110] as [number, number, number],
    },
    {
      label: 'LESSON FREQUENCY',
      value: `${report.weeklySessionAverage} / wk`,
      sub: `${report.totalMonthSessions} Sessions / Month`,
      bg: [240, 249, 255] as [number, number, number],
      border: [186, 230, 253] as [number, number, number],
      accent: [3, 105, 161] as [number, number, number],
    },
    {
      label: 'SELF-REFLECTION',
      value: `${report.selfReflectCompleted} / ${report.selfReflectTotal} (${report.selfReflectPercentage}%)`,
      sub: 'Daily Diary Self-Reflect Tasks',
      bg: [236, 253, 245] as [number, number, number],
      border: [167, 243, 208] as [number, number, number],
      accent: [4, 120, 87] as [number, number, number],
    },
    {
      label: 'EST. COMPLETION',
      value:
        report.estimatedMonthsToFinish === 0
          ? 'Khatam Completed'
          : `~${report.estimatedMonthsToFinish} Months`,
      sub: 'Curriculum Pace: Mumtaz (A+)',
      bg: [255, 251, 235] as [number, number, number],
      border: [253, 230, 138] as [number, number, number],
      accent: [180, 83, 9] as [number, number, number],
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * (kpiWidth + kpiGap);
    doc.setFillColor(...kpi.bg);
    doc.setDrawColor(...kpi.border);
    doc.setLineWidth(0.35);
    doc.roundedRect(x, y, kpiWidth, kpiHeight, 2, 2, 'FD');

    doc.setTextColor(...kpi.accent);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(kpi.label, x + 3, y + 5);

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9.5);
    doc.text(kpi.value, x + 3, y + 11.5);

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.text(kpi.sub, x + 3, y + 16.5);
  });

  y += kpiHeight + 6;

  // =========================================================================
  // 3. DASHBOARD VISUALIZATIONS (HIGH-RES VECTOR CHARTS)
  // =========================================================================
  const chartBoxGap = 4;
  const chartBoxW = (contentWidth - chartBoxGap) / 2;
  const chartBoxH = 62;

  // --- Chart 1: 30-Parah Completion Progress Over Time ---
  const c1X = margin;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.roundedRect(c1X, y, chartBoxW, chartBoxH, 2.5, 2.5, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('30-Parah (Juz) Completion Levels Over Time', c1X + 4, y + 6);

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text('Cumulative Juz completed vs. target trajectory (Max 30 Juz)', c1X + 4, y + 10.5);

  const plot1X = c1X + 10;
  const plot1Y = y + 15;
  const plot1W = chartBoxW - 15;
  const plot1H = 36;

  // Gridlines & Y-axis labels (0, 10, 20, 30)
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  [0, 10, 20, 30].forEach((val) => {
    const gy = plot1Y + plot1H - (val / 30) * plot1H;
    doc.line(plot1X, gy, plot1X + plot1W, gy);
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(6);
    doc.text(String(val), plot1X - 2, gy + 1, { align: 'right' });
  });

  const timeline = report.parahTimeline;
  if (timeline.length > 0) {
    const stepX = timeline.length > 1 ? plot1W / (timeline.length - 1) : plot1W;

    // Draw Target Pace line (Amber)
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.5);
    for (let i = 0; i < timeline.length - 1; i++) {
      const x1 = plot1X + i * stepX;
      const y1 = plot1Y + plot1H - (timeline[i].targetParahs / 30) * plot1H;
      const x2 = plot1X + (i + 1) * stepX;
      const y2 = plot1Y + plot1H - (timeline[i + 1].targetParahs / 30) * plot1H;
      doc.line(x1, y1, x2, y2);
    }

    // Draw Completed Parahs curve & points (Teal)
    doc.setDrawColor(13, 148, 136);
    doc.setLineWidth(0.9);
    for (let i = 0; i < timeline.length - 1; i++) {
      const x1 = plot1X + i * stepX;
      const y1 = plot1Y + plot1H - (timeline[i].completedParahs / 30) * plot1H;
      const x2 = plot1X + (i + 1) * stepX;
      const y2 = plot1Y + plot1H - (timeline[i + 1].completedParahs / 30) * plot1H;
      doc.line(x1, y1, x2, y2);
    }

    timeline.forEach((pt, i) => {
      const px = plot1X + i * stepX;
      const py = plot1Y + plot1H - (pt.completedParahs / 30) * plot1H;
      doc.setFillColor(13, 148, 136);
      doc.circle(px, py, 1.1, 'F');

      doc.setTextColor(15, 118, 110);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6);
      doc.text(String(pt.completedParahs), px, py - 2, { align: 'center' });

      doc.setTextColor(71, 85, 105);
      doc.setFont('helvetica', 'normal');
      doc.text(pt.month, px, plot1Y + plot1H + 4.5, { align: 'center' });
    });
  }

  // Legend for Chart 1
  doc.setFillColor(13, 148, 136);
  doc.rect(plot1X, y + chartBoxH - 4.5, 3, 1.8, 'F');
  doc.setTextColor(51, 65, 85);
  doc.setFontSize(6);
  doc.text('Completed Parahs (Juz)', plot1X + 4.5, y + chartBoxH - 3);

  doc.setFillColor(217, 119, 6);
  doc.rect(plot1X + 38, y + chartBoxH - 4.5, 3, 1.8, 'F');
  doc.text('Target Pace (Juz)', plot1X + 42.5, y + chartBoxH - 3);

  // --- Chart 2: Student Lesson Frequency Over Time ---
  const c2X = margin + chartBoxW + chartBoxGap;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.roundedRect(c2X, y, chartBoxW, chartBoxH, 2.5, 2.5, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Student Lesson Frequency Over Time', c2X + 4, y + 6);

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text('Weekly Sabaq, Sabqi & Manzil sessions + Total lessons trend', c2X + 4, y + 10.5);

  const plot2X = c2X + 10;
  const plot2Y = y + 15;
  const plot2W = chartBoxW - 15;
  const plot2H = 36;

  const freq = report.lessonFrequency;
  const maxFreqY = Math.max(
    10,
    ...freq.map((f) => Math.max(f.totalSessions + 1, 10))
  );

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  [0, Math.round(maxFreqY / 2), maxFreqY].forEach((val) => {
    const gy = plot2Y + plot2H - (val / maxFreqY) * plot2H;
    doc.line(plot2X, gy, plot2X + plot2W, gy);
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(6);
    doc.text(String(val), plot2X - 2, gy + 1, { align: 'right' });
  });

  if (freq.length > 0) {
    const groupW = plot2W / freq.length;
    const barW = 3.2;

    freq.forEach((wk, i) => {
      const gx = plot2X + i * groupW + groupW / 2;

      // Sabaq bar (Teal)
      const hSabaq = (wk.sabaqSessions / maxFreqY) * plot2H;
      doc.setFillColor(13, 148, 136);
      doc.rect(gx - barW * 1.6, plot2Y + plot2H - hSabaq, barW, hSabaq, 'F');

      // Sabqi bar (Sky)
      const hSabqi = (wk.sabqiSessions / maxFreqY) * plot2H;
      doc.setFillColor(2, 132, 199);
      doc.rect(gx - barW * 0.4, plot2Y + plot2H - hSabqi, barW, hSabqi, 'F');

      // Manzil bar (Amber)
      const hManzil = (wk.manzilSessions / maxFreqY) * plot2H;
      doc.setFillColor(217, 119, 6);
      doc.rect(gx + barW * 0.8, plot2Y + plot2H - hManzil, barW, hManzil, 'F');

      // Week label
      doc.setTextColor(71, 85, 105);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.text(wk.period, gx, plot2Y + plot2H + 4.5, { align: 'center' });
    });

    // Total Weekly Lessons Line
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.7);
    for (let i = 0; i < freq.length - 1; i++) {
      const x1 = plot2X + i * groupW + groupW / 2;
      const y1 = plot2Y + plot2H - (freq[i].totalSessions / maxFreqY) * plot2H;
      const x2 = plot2X + (i + 1) * groupW + groupW / 2;
      const y2 = plot2Y + plot2H - (freq[i + 1].totalSessions / maxFreqY) * plot2H;
      doc.line(x1, y1, x2, y2);
    }
    freq.forEach((wk, i) => {
      const cx = plot2X + i * groupW + groupW / 2;
      const cy = plot2Y + plot2H - (wk.totalSessions / maxFreqY) * plot2H;
      doc.setFillColor(15, 23, 42);
      doc.circle(cx, cy, 0.9, 'F');
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.8);
      doc.text(`${wk.totalSessions}`, cx, cy - 1.8, { align: 'center' });
    });
  }

  // Legend for Chart 2
  doc.setFillColor(13, 148, 136);
  doc.rect(plot2X, y + chartBoxH - 4.5, 2.5, 1.8, 'F');
  doc.setTextColor(51, 65, 85);
  doc.setFontSize(5.8);
  doc.text('Sabaq', plot2X + 3.5, y + chartBoxH - 3);

  doc.setFillColor(2, 132, 199);
  doc.rect(plot2X + 16, y + chartBoxH - 4.5, 2.5, 1.8, 'F');
  doc.text('Sabqi', plot2X + 19.5, y + chartBoxH - 3);

  doc.setFillColor(217, 119, 6);
  doc.rect(plot2X + 32, y + chartBoxH - 4.5, 2.5, 1.8, 'F');
  doc.text('Manzil', plot2X + 35.5, y + chartBoxH - 3);

  doc.setFillColor(15, 23, 42);
  doc.rect(plot2X + 49, y + chartBoxH - 4.5, 2.5, 1.8, 'F');
  doc.text('Total/wk', plot2X + 52.5, y + chartBoxH - 3);

  y += chartBoxH + 6;

  // =========================================================================
  // 4. COMPLETE 30-PARAH (JUZ 1-30) MAP COMPLETION STATUS
  // =========================================================================
  const mapSectionH = 82;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentWidth, mapSectionH, 2.5, 2.5, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    `30-Parah (Juz 1–30) Map Completion Status — ${report.studentName}`,
    margin + 4,
    y + 6.5
  );

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(
    `Completed: ${report.completedParahs}/30 Juz (${report.completionPercentage}%)   |   Active In-Progress: Juz ${report.inProgressParah}   |   Upcoming: ${report.remainingParahs} Juz`,
    margin + 4,
    y + 11.5
  );

  // 6 columns x 5 rows grid for all 30 Parahs
  const cols = 6;
  const rows = 5;
  const gridX = margin + 4;
  const gridY = y + 15;
  const cellGapX = 2.5;
  const cellGapY = 2.5;
  const cellW = (contentWidth - 8 - cellGapX * (cols - 1)) / cols;
  const cellH = (mapSectionH - 20 - cellGapY * (rows - 1)) / rows;

  report.parahMapStatuses.forEach((item, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const cx = gridX + col * (cellW + cellGapX);
    const cy = gridY + row * (cellH + cellGapY);

    if (item.status === 'Completed') {
      doc.setFillColor(204, 251, 241); // Teal-100
      doc.setDrawColor(13, 148, 136); // Teal-600
      doc.setLineWidth(0.4);
      doc.roundedRect(cx, cy, cellW, cellH, 1.5, 1.5, 'FD');

      doc.setTextColor(15, 118, 110);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(`Juz ${item.juzNumber}`, cx + 2.5, cy + 4.8);

      doc.setFontSize(6);
      doc.text('COMPLETED', cx + 2.5, cy + 9.2);
    } else if (item.status === 'In Progress') {
      doc.setFillColor(254, 243, 199); // Amber-100
      doc.setDrawColor(217, 119, 6); // Amber-600
      doc.setLineWidth(0.5);
      doc.roundedRect(cx, cy, cellW, cellH, 1.5, 1.5, 'FD');

      doc.setTextColor(180, 83, 9);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(`Juz ${item.juzNumber}`, cx + 2.5, cy + 4.8);

      doc.setFontSize(6);
      doc.text('IN PROGRESS', cx + 2.5, cy + 9.2);
    } else {
      doc.setFillColor(248, 250, 252); // Slate-50
      doc.setDrawColor(226, 232, 240); // Slate-200
      doc.setLineWidth(0.25);
      doc.roundedRect(cx, cy, cellW, cellH, 1.5, 1.5, 'FD');

      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(`Juz ${item.juzNumber}`, cx + 2.5, cy + 4.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.text('UPCOMING', cx + 2.5, cy + 9.2);
    }
  });

  y += mapSectionH + 6;

  // =========================================================================
  // 5. RECENT DAILY DIARY & TEACHER FEEDBACK SUMMARY
  // =========================================================================
  const diaryH = 48;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentWidth, diaryH, 2.5, 2.5, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Recent Recorded Class Entries & Teacher Feedback', margin + 4, y + 6);

  let rowY = y + 12;
  if (report.recentDiary.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text('No recorded diary lessons yet.', margin + 4, rowY);
  } else {
    report.recentDiary.forEach((entry) => {
      doc.setTextColor(15, 118, 110);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      const selfReflectTag = entry.selfReflectCompleted ? '[Self-Reflect Done]' : '[Self-Reflect Pending]';
      doc.text(
        `${entry.date}  •  ${entry.type}: ${entry.portion}  •  Grade: ${entry.grade}  •  ${selfReflectTag}`,
        margin + 4,
        rowY
      );

      doc.setTextColor(71, 85, 105);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      const fbText = (entry.teacherFeedback || entry.note || '').slice(0, 125);
      doc.text(`Teacher Feedback: ${fbText}`, margin + 4, rowY + 4.2);

      rowY += 11;
    });
  }

  // Footer
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.text(
    `Verified by ${report.tutor} • Noorly Global Quran Academy Official Academic Record (${report.reportId})`,
    pageWidth / 2,
    290,
    { align: 'center' }
  );

  // Trigger browser download
  try {
    doc.save(report.fileName);
  } catch {
    // Fallback in environments blocking direct anchor download
  }

  let pdfDataUri = '';
  try {
    pdfDataUri = doc.output('datauristring');
  } catch {
    pdfDataUri = '';
  }

  return {
    fileName: report.fileName,
    reportId: report.reportId,
    pageCount: doc.getNumberOfPages(),
    pdfDataUri,
    exportedAtIso: new Date().toISOString(),
  };
}
