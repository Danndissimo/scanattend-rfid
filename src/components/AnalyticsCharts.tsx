import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import type {
  AnalyticsSummary,
  CourseYearBucket,
  EventComparisonItem,
  TimelineBucket,
} from '../types';

Chart.defaults.font.family = "'Poppins', 'Montserrat', sans-serif";
Chart.defaults.color = '#4A383B';

interface AnalyticsChartsProps {
  byCourseAndYear: CourseYearBucket[];
  genderBreakdown: AnalyticsSummary['genderBreakdown'];
  timeline15Min: TimelineBucket[];
  eventComparison: EventComparisonItem[];
}

export function AnalyticsCharts({
  byCourseAndYear,
  genderBreakdown,
  timeline15Min,
  eventComparison,
}: AnalyticsChartsProps) {
  const courseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const genderCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const timelineCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const comparisonCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!courseCanvasRef.current) return;
    const chart = new Chart(courseCanvasRef.current, {
      type: 'bar',
      data: {
        labels: byCourseAndYear.map((c) => c.course),
        datasets: [
          {
            label: '1st Year',
            data: byCourseAndYear.map((c) => c.y1),
            backgroundColor: '#FDE68A',
            borderRadius: 3,
          },
          {
            label: '2nd Year',
            data: byCourseAndYear.map((c) => c.y2),
            backgroundColor: '#E8B931',
            borderRadius: 3,
          },
          {
            label: '3rd Year',
            data: byCourseAndYear.map((c) => c.y3),
            backgroundColor: '#A63446',
            borderRadius: 3,
          },
          {
            label: '4th Year',
            data: byCourseAndYear.map((c) => c.y4),
            backgroundColor: '#6E0D25',
            borderRadius: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 11, font: { size: 11 } } },
        },
        scales: {
          x: { stacked: true, grid: { display: false } },
          y: { stacked: true, beginAtZero: true, ticks: { stepSize: 1, precision: 0 } },
        },
      },
    });
    return () => chart.destroy();
  }, [byCourseAndYear]);

  useEffect(() => {
    if (!genderCanvasRef.current) return;
    const chart = new Chart(genderCanvasRef.current, {
      type: 'doughnut',
      data: {
        labels: ['Male', 'Female', 'Other'],
        datasets: [
          {
            data: [
              genderBreakdown.Male.count,
              genderBreakdown.Female.count,
              genderBreakdown.Other.count,
            ],
            backgroundColor: ['#6E0D25', '#E8B931', '#B89B72'],
            borderWidth: 2,
            borderColor: '#FFFDF8',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 11, font: { size: 11 } } },
        },
      },
    });
    return () => chart.destroy();
  }, [genderBreakdown]);

  useEffect(() => {
    if (!timelineCanvasRef.current) return;
    const chart = new Chart(timelineCanvasRef.current, {
      type: 'line',
      data: {
        labels: timeline15Min.map((t) => t.interval),
        datasets: [
          {
            label: 'Check-Ins per 15-Min Window',
            data: timeline15Min.map((t) => t.count),
            borderColor: '#6E0D25',
            backgroundColor: 'rgba(110, 13, 37, 0.14)',
            fill: true,
            tension: 0.3,
            pointRadius: 4,
            pointBackgroundColor: '#6E0D25',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, ticks: { stepSize: 1, precision: 0 } },
        },
      },
    });
    return () => chart.destroy();
  }, [timeline15Min]);

  useEffect(() => {
    if (!comparisonCanvasRef.current || eventComparison.length < 2) return;
    const chart = new Chart(comparisonCanvasRef.current, {
      type: 'bar',
      data: {
        labels: eventComparison.map((e) =>
          e.event_name.length > 26 ? `${e.event_name.slice(0, 26)}…` : e.event_name
        ),
        datasets: [
          {
            label: 'Male',
            data: eventComparison.map((e) => e.male),
            backgroundColor: '#6E0D25',
            borderRadius: 3,
          },
          {
            label: 'Female',
            data: eventComparison.map((e) => e.female),
            backgroundColor: '#E8B931',
            borderRadius: 3,
          },
          {
            label: 'Other',
            data: eventComparison.map((e) => e.other),
            backgroundColor: '#B89B72',
            borderRadius: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 11, font: { size: 11 } } },
        },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, ticks: { stepSize: 1, precision: 0 } },
        },
      },
    });
    return () => chart.destroy();
  }, [eventComparison]);

  return (
    <div className="space-y-4">
      <div className="grid lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-[6px] bg-[#FFFDF8] p-5 border border-[#E5DAC3] shadow-[0_1px_3px_rgba(110,13,37,0.04)]">
          <h3 className="font-heading text-sm font-bold text-[#2B1D1E]">
            Attendance by Course &amp; Year Level
          </h3>
          <p className="text-[11px] text-[#6B5B5E] mb-4">
            Stacked distribution across 1st to 4th year students
          </p>
          <div className="h-60">
            {byCourseAndYear.length > 0 ? (
              <canvas ref={courseCanvasRef} />
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#6B5B5E]">
                No attendance records match the current filter.
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-3 rounded-[6px] bg-[#FFFDF8] p-5 border border-[#E5DAC3] shadow-[0_1px_3px_rgba(110,13,37,0.04)]">
          <h3 className="font-heading text-sm font-bold text-[#2B1D1E]">Gender Distribution</h3>
          <p className="text-[11px] text-[#6B5B5E] mb-4">Share of verified attendees</p>
          <div className="h-60">
            <canvas ref={genderCanvasRef} />
          </div>
        </div>

        <div className="lg:col-span-4 rounded-[6px] bg-[#FFFDF8] p-5 border border-[#E5DAC3] shadow-[0_1px_3px_rgba(110,13,37,0.04)]">
          <h3 className="font-heading text-sm font-bold text-[#2B1D1E]">
            Check-In Arrival Timeline (15-Min)
          </h3>
          <p className="text-[11px] text-[#6B5B5E] mb-4">
            Tap volume grouped into 15-minute intervals
          </p>
          <div className="h-60">
            {timeline15Min.length > 0 ? (
              <canvas ref={timelineCanvasRef} />
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#6B5B5E]">
                No arrival timestamps for the selected filter.
              </div>
            )}
          </div>
        </div>
      </div>

      {eventComparison.length >= 2 && (
        <div className="rounded-[6px] bg-[#FFFDF8] p-5 border border-[#E5DAC3] shadow-[0_1px_3px_rgba(110,13,37,0.04)]">
          <h3 className="font-heading text-sm font-bold text-[#2B1D1E]">
            Multi-Event Turnout Comparison
          </h3>
          <p className="text-[11px] text-[#6B5B5E] mb-4">
            Side-by-side comparison across selected college events
          </p>
          <div className="h-60">
            <canvas ref={comparisonCanvasRef} />
          </div>
        </div>
      )}
    </div>
  );
}
