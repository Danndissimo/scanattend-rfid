import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import type { StudentAttendanceEvent } from '../types';

interface StudentAttendanceChartsProps {
  events: StudentAttendanceEvent[];
}

export function StudentAttendanceCharts({ events }: StudentAttendanceChartsProps) {
  const eventChartRef = useRef<HTMLCanvasElement | null>(null);
  const summaryChartRef = useRef<HTMLCanvasElement | null>(null);
  const completedEvents = events.filter((event) => event.eligible && event.status === 'Completed');
  const attended = completedEvents.filter((event) => event.time_in).length;
  const absences = completedEvents.length - attended;

  useEffect(() => {
    if (!eventChartRef.current || completedEvents.length === 0) return;
    const chart = new Chart(eventChartRef.current, {
      type: 'bar',
      data: {
        labels: completedEvents.map((event) =>
          event.event_name.length > 24 ? `${event.event_name.slice(0, 24)}…` : event.event_name
        ),
        datasets: [
          {
            label: 'Attended',
            data: completedEvents.map((event) => (event.time_in ? 1 : 0)),
            backgroundColor: '#6E0D25',
            borderRadius: 3,
          },
          {
            label: 'Absent',
            data: completedEvents.map((event) => (event.time_in ? 0 : 1)),
            backgroundColor: '#E8B931',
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
          y: {
            beginAtZero: true,
            max: 1,
            ticks: { stepSize: 1, callback: (value) => (Number(value) === 1 ? 'Yes' : 'No') },
          },
        },
      },
    });
    return () => chart.destroy();
  }, [completedEvents]);

  useEffect(() => {
    if (!summaryChartRef.current || completedEvents.length === 0) return;
    const chart = new Chart(summaryChartRef.current, {
      type: 'doughnut',
      data: {
        labels: ['Attended', 'Absent'],
        datasets: [
          {
            data: [attended, absences],
            backgroundColor: ['#6E0D25', '#E8B931'],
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
  }, [completedEvents, attended, absences]);

  return (
    <div className="grid lg:grid-cols-5 gap-4">
      <section className="lg:col-span-3 rounded-[6px] bg-[#FFFDF8] p-5 border border-[#E5DAC3] shadow-[0_1px_3px_rgba(110,13,37,0.04)]">
        <h2 className="font-heading text-sm font-bold text-[#2B1D1E]">Attendance by Event</h2>
        <p className="text-[11px] text-[#6B5B5E] mb-4">
          Your attendance at completed events you were eligible to attend
        </p>
        <div className="h-60">
          {completedEvents.length > 0 ? (
            <canvas ref={eventChartRef} />
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-[#6B5B5E]">
              No completed eligible events yet.
            </div>
          )}
        </div>
      </section>

      <section className="lg:col-span-2 rounded-[6px] bg-[#FFFDF8] p-5 border border-[#E5DAC3] shadow-[0_1px_3px_rgba(110,13,37,0.04)]">
        <h2 className="font-heading text-sm font-bold text-[#2B1D1E]">Attendance Summary</h2>
        <p className="text-[11px] text-[#6B5B5E] mb-4">Attended events compared with absences</p>
        <div className="h-60">
          {completedEvents.length > 0 ? (
            <canvas ref={summaryChartRef} />
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-[#6B5B5E]">
              Attendance analytics will appear after events are completed.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
