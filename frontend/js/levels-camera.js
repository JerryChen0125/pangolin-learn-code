// Optional camera layer: existing handlers still own navigation, watering and logout.
(() => {
    const scene = document.querySelector('.scene');
    const objects = document.getElementById('objects');
    if (!scene || !objects) return;

    const hotspots = [
        ['hole-1', '開始挑戰', '走進櫻花地洞，繼續你的程式冒險。', '進入關卡'],
        ['fertilizer-shop-entry', '櫻花商店', '準備下一趟旅程所需的養分。', '前往商店'],
        ['notice-scroll-entry', '排行榜', '看看大家累積的學習成果。', '查看排行'],
        ['pangolin-lottie', '個人資料', '和穿山甲一起回顧你的成長。', '查看資料'],
        ['sapling-trigger', '我的樹苗', '每一次練習，都讓這株樹苗更茁壯。', '返回全景'],
        ['logout-sign-entry', '離開大廳', '準備離開了嗎？下次再一起繼續。', '登出'],
    ].map(([id, title, description, action]) => ({
        element: document.getElementById(id), title, description, action,
    })).filter(item => item.element);

    const world = document.createElement('div');
    world.className = 'camera-world';
    objects.before(world);
    world.append(objects);
    scene.classList.add('camera-ready');

    const vignette = document.createElement('div');
    vignette.className = 'camera-vignette';
    vignette.setAttribute('aria-hidden', 'true');
    scene.append(vignette);

    const controls = document.createElement('div');
    controls.className = 'camera-controls';
    controls.innerHTML = `
        <button type="button" id="camera-reset" hidden>← 返回全景</button>
        <button type="button" id="camera-toggle" aria-pressed="true">3D 視角：開</button>`;
    scene.append(controls);
    const resetButton = controls.querySelector('#camera-reset');
    const toggleButton = controls.querySelector('#camera-toggle');

    const panel = document.createElement('section');
    panel.className = 'camera-panel';
    panel.hidden = true;
    panel.setAttribute('aria-label', '場景入口');
    panel.innerHTML = `
        <div class="camera-panel-copy" aria-live="polite">
            <h2 id="camera-title"></h2><p id="camera-description"></p>
        </div>
        <button type="button" id="camera-action"></button>`;
    scene.append(panel);
    const actionButton = panel.querySelector('#camera-action');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    let enabled = true;
    try { enabled = localStorage.getItem('levels-camera-enabled') !== 'false'; } catch (_) {}
    let selected = null;
    let replaying = false;
    let pointerFrame = 0;

    function reset(restoreFocus = false) {
        const previous = selected;
        selected = null;
        cancelAnimationFrame(pointerFrame);
        pointerFrame = 0;
        scene.classList.remove('camera-focused');
        objects.querySelectorAll('.camera-selected').forEach(el => el.classList.remove('camera-selected'));
        world.classList.remove('is-tracking');
        world.style.transform = '';
        world.style.setProperty('--camera-depth', '0px');
        panel.hidden = true;
        resetButton.hidden = true;
        if (restoreFocus && previous) previous.element.focus({ preventScroll: true });
    }

    function focus(item) {
        cancelAnimationFrame(pointerFrame);
        pointerFrame = 0;
        // Measure in the original layout, not in the previously zoomed camera.
        const previousTransform = getComputedStyle(world).transform;
        world.style.transition = 'none';
        world.style.transform = 'none';
        world.style.setProperty('--camera-depth', '0px');
        const bounds = item.element.getBoundingClientRect();
        const viewport = scene.getBoundingClientRect();
        const x = bounds.left + bounds.width / 2 - viewport.left;
        const y = bounds.top + bounds.height / 2 - viewport.top;
        world.style.transform = previousTransform;
        void world.offsetWidth;
        world.style.transition = '';
        world.classList.remove('is-tracking');

        const scale = viewport.width < 600 ? 1.55 : 1.8;
        // Clamp the camera to the illustrated world, particularly the shop on the right edge.
        const limitX = (scale - 1) * viewport.width / 2;
        const limitY = (scale - 1) * viewport.height / 2;
        const tx = Math.max(-limitX, Math.min(limitX, (viewport.width / 2 - x) * scale));
        const ty = Math.max(-limitY, Math.min(limitY,
            (viewport.height / 2 - y) * scale - viewport.height * .08));
        world.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
        vignette.style.setProperty('--focus-x', `${viewport.width / 2 + (x - viewport.width / 2) * scale + tx}px`);
        vignette.style.setProperty('--focus-y', `${viewport.height / 2 + (y - viewport.height / 2) * scale + ty}px`);

        selected = item;
        objects.querySelectorAll('.camera-selected').forEach(el => el.classList.remove('camera-selected'));
        // Highlight the top-level group without overwriting its existing animation transforms.
        let group = item.element;
        while (group.parentElement !== objects) group = group.parentElement;
        group.classList.add('camera-selected');
        scene.classList.add('camera-focused');
        panel.querySelector('#camera-title').textContent = item.title;
        panel.querySelector('#camera-description').textContent = item.description;
        actionButton.textContent = item.action;
        panel.hidden = false;
        resetButton.hidden = false;
        actionButton.focus({ preventScroll: true });
    }

    hotspots.forEach(item => {
        item.element.setAttribute('role', 'button');
        item.element.setAttribute('tabindex', '0');
        item.element.setAttribute('aria-label', item.title);
        item.element.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                item.element.click();
            }
        });
    });

    // Capture before levels.js so focusing never triggers navigation or logout.
    objects.addEventListener('click', event => {
        if (!enabled || replaying) return;
        const item = hotspots.find(item => item.element.contains(event.target));
        if (!item) {
            if (selected) reset(true);
            return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        focus(item);
    }, true);

    actionButton.addEventListener('click', () => {
        if (!selected) return;
        const item = selected;
        reset(true);
        if (item.element.id === 'sapling-trigger') return;
        replaying = true;
        try { item.element.click(); } finally { replaying = false; }
    });
    resetButton.addEventListener('click', () => reset(true));

    function updateToggle() {
        toggleButton.setAttribute('aria-pressed', String(enabled));
        toggleButton.textContent = `3D 視角：${enabled ? '開' : '關'}`;
    }
    toggleButton.addEventListener('click', () => {
        reset();
        enabled = !enabled;
        updateToggle();
        try { localStorage.setItem('levels-camera-enabled', String(enabled)); } catch (_) {}
    });
    updateToggle();

    scene.addEventListener('pointermove', event => {
        if (!enabled || selected || reducedMotion.matches || !finePointer.matches ||
            event.target.closest('.game-hud, .camera-controls, .camera-panel, .tree-admin-panel')) return;
        cancelAnimationFrame(pointerFrame);
        pointerFrame = requestAnimationFrame(() => {
            const bounds = scene.getBoundingClientRect();
            const px = (event.clientX - bounds.left) / bounds.width - .5;
            const py = (event.clientY - bounds.top) / bounds.height - .5;
            world.classList.add('is-tracking');
            world.style.transform = `perspective(1400px) rotateX(${-py * 1.4}deg) rotateY(${px * 1.8}deg) scale(1.015)`;
            world.style.setProperty('--camera-depth', '12px');
        });
    });
    scene.addEventListener('pointerleave', () => { if (!selected) reset(); });
    scene.addEventListener('click', event => {
        if (selected && (event.target === scene || event.target === world)) reset(true);
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && selected) reset(true);
    });
    window.addEventListener('resize', () => reset());
    window.addEventListener('pageshow', () => reset());
    reducedMotion.addEventListener('change', () => reset());
})();
