/* Reveal the original heading without reflow or changes to its text. */
(() => {
    'use strict';
    const heading = document.getElementById('headline');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!heading || motion.matches || document.hidden || !window.CSS?.highlights || typeof Highlight !== 'function')
        return;
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    const positions = [];
    let text;
    const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('fr', {
        granularity: 'grapheme'
    }) : null;
    while ((text = walker.nextNode())) {
        let offset = 0;
        const parts = segmenter ? Array.from(segmenter.segment(text.data), part => part.segment) : Array.from(text.data);
        for (const part of parts) {
            positions.push({
                node: text, start: offset, end: offset + part.length
            });
            offset += part.length;
        }
    }
    if (!positions.length)
        return;
    const name = 'headline-pending';
    const range = document.createRange();
    const last = positions[positions.length - 1];
    range.setStart(positions[0].node, positions[0].start);
    range.setEnd(last.node, last.end);
    CSS.highlights.set(name, new Highlight(range));
    const cursor = document.createElement('i');
    cursor.className = 'headline-cursor';
    cursor.setAttribute('aria-hidden', 'true');
    heading.append(cursor);
    let frame = 0, startTime = null, count = 0, finished = false;
    const caret = document.createRange();
    function placeCursor() {
        const pos = positions[Math.max(0, count - 1)];
        caret.setStart(pos.node, count ? pos.end : pos.start);
        caret.collapse(true);
        const rect = caret.getBoundingClientRect();
        const parent = heading.getBoundingClientRect();
        cursor.style.left = `${Math.max(0, Math.min(parent.width - 3, rect.left - parent.left))}px`;
        cursor.style.top = `${rect.top - parent.top + rect.height * .1}px`;
        cursor.style.height = `${rect.height * .8}px`;
    }
    function finish() {
        if (finished)
            return;
        finished = true;
        cancelAnimationFrame(frame);
        CSS.highlights.delete(name);
        cursor.remove();
        window.removeEventListener('resize', placeCursor);
        document.removeEventListener('visibilitychange', onVisibility);
        motion.removeEventListener('change', onMotion);
    }
    function onVisibility() {
        if (document.hidden)
            finish();
    }
    function onMotion(event) {
        if (event.matches)
            finish();
    }
    function tick(time) {
        if (startTime === null)
            startTime = time;
        const next = Math.min(positions.length, Math.floor((time - startTime) / 32));
        if (next === positions.length) {
            finish();
            return;
        }
        if (next !== count) {
            count = next;
            range.setStart(positions[count].node, positions[count].start);
            placeCursor();
        }
        frame = requestAnimationFrame(tick);
    }
    window.addEventListener('resize', placeCursor);
    document.addEventListener('visibilitychange', onVisibility);
    motion.addEventListener('change', onMotion);
    placeCursor();
    frame = requestAnimationFrame(tick);
})();
