import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Bar, BarChart, XAxis, YAxis, ZoomAndPan } from '../../../src';
import { assertNotNull } from '../../helper/assertNotNull';
import { splitZoomProps, ZoomTestProps } from '../../helper/splitZoomProps';
import { pointerBindings, pointerEvent } from './zoomGestureTestHelpers';

const data = Array.from({ length: 10 }, (_, i) => ({ name: `#${i}`, value: 100 }));

function renderChart(props: ZoomTestProps = {}) {
  const onBarClick = vi.fn();
  const onChartClick = vi.fn();
  const onCardClick = vi.fn();
  const onViewportChange = vi.fn();
  const { gestureProps, viewportProbe } = splitZoomProps({
    initialViewport: { x: { start: 0.25, end: 0.75 } },
    onViewportChange,
    ...props,
  });
  const chart = (pointer = gestureProps.pointer) => (
    <BarChart width={400} height={300} data={data} onClick={onChartClick}>
      <XAxis dataKey="name" />
      <YAxis />
      <Bar dataKey="value" isAnimationActive={false} onClick={onBarClick} />
      {viewportProbe}
      <ZoomAndPan {...gestureProps} pointer={pointer} />
    </BarChart>
  );
  const { container, rerender, unmount } = render(chart());
  container.addEventListener('click', onCardClick);
  const disablePointer = () => rerender(chart(false));
  const bar = container.querySelectorAll('.recharts-bar-rectangle')[4];
  assertNotNull(bar);
  onViewportChange.mockClear();
  return { bar, onBarClick, onChartClick, onCardClick, onViewportChange, disablePointer, unmount };
}

function drag(bar: Element, distance: number, shiftKey = false): void {
  act(() => {
    bar.dispatchEvent(pointerEvent('pointerdown', { clientX: 200, clientY: 150, shiftKey }));
    window.dispatchEvent(pointerEvent('pointermove', { clientX: 200 + distance, clientY: 150, shiftKey }));
  });
}

function release(distance: number, shiftKey = false): void {
  act(() => {
    window.dispatchEvent(pointerEvent('pointerup', { clientX: 200 + distance, clientY: 150, buttons: 0, shiftKey }));
  });
}

describe('the click that follows a drag', () => {
  it('does not reach the bar or the chart after a pan just beyond the click tolerance', () => {
    const { bar, onBarClick, onChartClick, onViewportChange } = renderChart();
    drag(bar, 3);
    expect(onViewportChange).not.toHaveBeenCalled();
    act(() => {
      window.dispatchEvent(pointerEvent('pointermove', { clientX: 205, clientY: 150 }));
      window.dispatchEvent(pointerEvent('pointerup', { pointerId: 2, buttons: 0 }));
    });
    release(5);
    fireEvent.click(bar, { detail: 1, clientX: 205, clientY: 150 });

    expect(onViewportChange).toHaveBeenCalledWith(
      expect.objectContaining({
        x: { start: expect.closeTo(0.25 - 5 / 660, 6), end: expect.closeTo(0.75 - 5 / 660, 6) },
      }),
    );
    expect(onBarClick).not.toHaveBeenCalled();
    expect(onChartClick).not.toHaveBeenCalled();
  });

  it('does not click the bar, chart or card when onSelect turns the gesture off', () => {
    const onSelect = vi.fn();
    const { bar, onBarClick, onChartClick, onCardClick, disablePointer } = renderChart({ onSelect });
    onSelect.mockImplementation(disablePointer);
    drag(bar, 5, true);
    release(5, true);
    fireEvent.click(bar, { detail: 1, clientX: 205, clientY: 150, shiftKey: true });

    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ x: { start: expect.any(Number), end: expect.any(Number) } });
    expect(onBarClick).not.toHaveBeenCalled();
    expect(onChartClick).not.toHaveBeenCalled();
    expect(onCardClick).not.toHaveBeenCalled();

    fireEvent.click(bar, { detail: 1, clientX: 205, clientY: 150 });
    expect(onBarClick).toHaveBeenCalledTimes(1);
    expect(onCardClick).toHaveBeenCalledTimes(1);
  });

  it('lets onSelect click a button without letting the drag click the bar', () => {
    const button = document.createElement('button');
    const onClick = vi.fn();
    button.addEventListener('click', onClick);
    const { bar, onBarClick } = renderChart({ onSelect: () => button.click() });
    const wrapper = bar.closest('.recharts-wrapper');
    assertNotNull(wrapper);
    wrapper.appendChild(button);
    drag(bar, 20, true);
    release(20, true);
    fireEvent.click(bar, { detail: 1, clientX: 220, clientY: 150, shiftKey: true });

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onBarClick).not.toHaveBeenCalled();
  });

  it.each([
    ['at the click tolerance', 4, {}],
    ['on an unzoomed chart', 6, { initialViewport: {} }],
    ['at the edge of the data', 6, { initialViewport: { x: { start: 0, end: 0.5 } } }],
    ['without a pan binding', 20, { pointer: pointerBindings({ pan: [] }) }],
  ] as const)('still clicks %s', (_, distance, props) => {
    const { bar, onBarClick, onChartClick, onViewportChange } = renderChart(props);
    drag(bar, distance);
    release(distance);
    fireEvent.click(bar, { detail: 1, clientX: 200 + distance, clientY: 150 });

    expect(onViewportChange).not.toHaveBeenCalled();
    expect(onBarClick).toHaveBeenCalledTimes(1);
    expect(onChartClick).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['stays within the click tolerance', 4, 4],
    ['ends where it started', 20, 0],
  ] as const)('still clicks if the selection %s', (_, move, end) => {
    const onSelect = vi.fn();
    const { bar, onBarClick } = renderChart({ onSelect });
    drag(bar, move, true);
    release(end, true);
    fireEvent.click(bar, { detail: 1, clientX: 200 + end, clientY: 150, shiftKey: true });

    expect(onSelect).not.toHaveBeenCalled();
    expect(onBarClick).toHaveBeenCalledTimes(1);
  });

  it('lets a keyboard or programmatic click through right after the release', () => {
    const { bar, onBarClick } = renderChart();
    drag(bar, 40);
    release(40);
    fireEvent.click(bar, { detail: 0 });
    expect(onBarClick).toHaveBeenCalledTimes(1);

    fireEvent.click(bar, { detail: 1, clientX: 240, clientY: 150 });
    expect(onBarClick).toHaveBeenCalledTimes(1);
  });

  it('leaves a click outside the chart alone', () => {
    const { bar } = renderChart();
    drag(bar, 300);
    release(300);

    expect(fireEvent.click(document.body, { detail: 1, clientX: 500, clientY: 150 })).toBe(true);
  });

  it('stops waiting for a click when another press starts', () => {
    const { bar, onBarClick } = renderChart();
    drag(bar, 40);
    release(40);
    drag(bar, 0);
    release(0);
    fireEvent.click(bar, { detail: 1, clientX: 200, clientY: 150 });

    expect(onBarClick).toHaveBeenCalledTimes(1);
  });

  it('stops waiting after the release if the browser sent no click', async () => {
    const { bar, onBarClick } = renderChart();
    drag(bar, 40);
    release(40);
    await new Promise(resolve => {
      setTimeout(resolve, 0);
    });
    fireEvent.click(bar, { detail: 1, clientX: 240, clientY: 150 });

    expect(onBarClick).toHaveBeenCalledTimes(1);
  });

  it('forgets the drag when the chart unmounts', () => {
    const onSelect = vi.fn();
    const { bar, unmount } = renderChart({ onSelect });
    drag(bar, 40, true);
    unmount();
    release(40, true);

    expect(onSelect).not.toHaveBeenCalled();
    expect(fireEvent.click(document.body, { detail: 1 })).toBe(true);
  });
});
