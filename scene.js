class MonsterScene extends Phaser.Scene {
    constructor() {
        super('MonsterScene');
        this.commandQueue = [];
        this.monster = {};       // holds references to current parts
        this.ws = null;
        this.connected = false;
    }

    preload() {
        // Load every body variant
        for (const color of PARTS.body.colors) {
            for (const shape of PARTS.body.shapes) {
                const key = `body_${color}${shape}`;
                this.load.image(key, `assets/${key}.png`);
            }
        }
        // Load arms
        for (const color of PARTS.arm.colors) {
            for (const shape of PARTS.arm.shapes) {
                const key = `arm_${color}${shape}`;
                this.load.image(key, `assets/${key}.png`);
            }
        }
        // Load legs
        for (const color of PARTS.leg.colors) {
            for (const shape of PARTS.leg.shapes) {
                const key = `leg_${color}${shape}`;
                this.load.image(key, `assets/${key}.png`);
            }
        }
        // Load eyes (single style axis)
        for (const style of PARTS.eye.styles) {
            const key = `eye_${style}`;
            this.load.image(key, `assets/${key}.png`);
        }
        // Load mouths (filenames are mouthA..J but mouth_closed_*,
        // so single-letter shapes have no underscore before the shape)
        for (const shape of PARTS.mouth.shapes) {
            const key = shape.length === 1 ? `mouth${shape}` : `mouth_${shape}`;
            this.load.image(key, `assets/${key}.png`);
        }
        // Load antennas
        for (const color of PARTS.antenna.colors) {
            for (const size of PARTS.antenna.sizes) {
                const key = `detail_${color}_antenna_${size}`;
                this.load.image(key, `assets/${key}.png`);
            }
        }
    }

    create() {
        this.statusText = this.add.text(10, 10, 'waiting for bridge connection...',
            { color: '#888', fontSize: '14px' });
        this.connectToBridge();
    }

    connectToBridge() {
        this.ws = new WebSocket('ws://localhost:8081');

        this.ws.onopen = () => {
            this.connected = true;
            this.statusText.setText('bridge connected');
            this.statusText.setColor('#6f6');
        };

        // IMPORTANT: this handler never touches game objects.
        // It only enqueues. update() applies changes on Phaser's schedule.
        this.ws.onmessage = (event) => {
            this.commandQueue.push(JSON.parse(event.data));
        };

        this.ws.onclose = () => {
            this.connected = false;
            this.statusText.setText('bridge disconnected — retrying...');
            this.statusText.setColor('#f66');
            setTimeout(() => this.connectToBridge(), 1000);
        };
        this.ws.onerror = () => { /* onclose fires next; retry happens there */ };
    }

    update() {
        // Handle tool requests coming from the MCP server
        while (this.commandQueue.length > 0) {
            const msg = this.commandQueue.shift();
            let result;
            try {
                result = this.executeCommand(msg.command, msg.params);
            } catch (err) {
                result = `Error executing ${msg.command}: ${err.message}`;
            }
            this.ws.send(JSON.stringify({ id: msg.id, result }));
        }
    }

    clearMonster() {
        for (const part of Object.values(this.monster).flat()) {
            if (part && part.destroy) part.destroy();
        }
        this.monster = {};
    }

    // Apply optional transform params (tint, scale, scaleX, scaleY, angle)
    // to a single Phaser image. Position nudges (dx, dy) are handled at
    // placement time by the caller.
    applyTransforms(img, params) {
        if (params.tint) {
            img.setTint(parseInt(params.tint.slice(1), 16));
        }
        if (params.scale != null) {
            img.setScale(params.scale);
        }
        if (params.scaleX != null) {
            img.scaleX = params.scaleX;
        }
        if (params.scaleY != null) {
            img.scaleY = params.scaleY;
        }
        if (params.angle != null) {
            img.setAngle(params.angle);
        }
    }

    // ============================================================
    // TODO: implement this. Each case applies one command and
    // returns a string describing what happened (or an error).
    // ============================================================
    executeCommand(command, params) {
        switch (command) {
            case 'clear_monster':
                this.clearMonster();
                return 'Monster cleared.';

            case 'create_body': {
                this.clearMonster();  // provided in starter code
                const key = `body_${params.color}${params.shape}`;
                const dx = params.dx || 0;
                const dy = params.dy || 0;
                this.monster.body = this.add.image(
                    CENTER_X + dx, CENTER_Y + dy, key);
                this.applyTransforms(this.monster.body, params);
                return `Created a ${params.color} type-${params.shape} body.`;
            }
            case 'add_arms': {
                const key = `arm_${params.color}${params.shape}`;
                if (this.monster.arms) {
                    for (const arm of this.monster.arms) if (arm) arm.destroy();
                }
                // Place arms at the body's left/right edge so they attach
                // to the shoulders regardless of body shape/width.
                const bodyW = this.monster.body ? this.monster.body.width
                                                : 2 * PARTS.arm.offset.x;
                const bodyH = this.monster.body ? this.monster.body.height
                                                : 2 * PARTS.arm.offset.y;
                const armX = bodyW / 2 - 5;  // at the body edge, slightly wider
                const armY = bodyH / 4;  // shoulder line, lower on the body
                const dx = params.dx || 0;
                const dy = params.dy || 0;
                const rightArm = this.add.image(
                    CENTER_X + armX + dx,
                    CENTER_Y + armY + dy, key);
                const leftArm = this.add.image(
                    CENTER_X - armX + dx,
                    CENTER_Y + armY + dy, key);
                this.applyTransforms(rightArm, params);
                this.applyTransforms(leftArm, params);
                leftArm.scaleX = -leftArm.scaleX;  // mirror the left arm
                this.monster.arms = [leftArm, rightArm];
                return `Added ${params.color} type-${params.shape} arms.`;
            }

            case 'add_legs': {
                const key = `leg_${params.color}${params.shape}`;
                if (this.monster.legs) {
                    for (const leg of this.monster.legs) if (leg) leg.destroy();
                }
                // Place legs at the body's bottom edge, spaced to the
                // lower-left/right regardless of body shape.
                const bodyW = this.monster.body ? this.monster.body.width
                                                : 2 * PARTS.leg.offset.x;
                const bodyH = this.monster.body ? this.monster.body.height
                                                : 2 * PARTS.leg.offset.y;
                const legX = bodyW / 4;
                const legY = bodyH / 2 + 30;  // hang below the body base
                const dx = params.dx || 0;
                const dy = params.dy || 0;
                const rightLeg = this.add.image(
                    CENTER_X + legX + dx,
                    CENTER_Y + legY + dy, key);
                const leftLeg = this.add.image(
                    CENTER_X - legX + dx,
                    CENTER_Y + legY + dy, key);
                this.applyTransforms(rightLeg, params);
                this.applyTransforms(leftLeg, params);
                leftLeg.scaleX = -leftLeg.scaleX;  // mirror the left leg
                this.monster.legs = [leftLeg, rightLeg];
                return `Added ${params.color} type-${params.shape} legs.`;
            }

            case 'add_eyes': {
                const key = `eye_${params.style}`;
                if (this.monster.eyes) {
                    for (const eye of this.monster.eyes) if (eye) eye.destroy();
                }
                const count = params.count || 2;
                const spacing = PARTS.eye.spacing;
                const dx = params.dx || 0;
                const dy = params.dy || 0;
                const eyes = [];
                for (let i = 0; i < count; i++) {
                    const offset = (i - (count - 1) / 2) * spacing;
                    const eye = this.add.image(
                        CENTER_X + offset + dx,
                        CENTER_Y + PARTS.eye.offset.y + dy, key);
                    this.applyTransforms(eye, params);
                    eyes.push(eye);
                }
                this.monster.eyes = eyes;
                return `Added ${count} ${params.style} eye${count > 1 ? 's' : ''}.`;
            }

            case 'add_mouth': {
                const key = params.shape.length === 1
                    ? `mouth${params.shape}` : `mouth_${params.shape}`;
                if (this.monster.mouth) this.monster.mouth.destroy();
                const dx = params.dx || 0;
                const dy = params.dy || 0;
                this.monster.mouth = this.add.image(
                    CENTER_X + PARTS.mouth.offset.x + dx,
                    CENTER_Y + PARTS.mouth.offset.y + dy, key);
                this.applyTransforms(this.monster.mouth, params);
                return `Added type-${params.shape} mouth.`;
            }

            case 'add_antennas': {
                const key = `detail_${params.color}_antenna_${params.size}`;
                if (this.monster.antennas) {
                    for (const ant of this.monster.antennas) if (ant) ant.destroy();
                }
                const bodyH = this.monster.body ? this.monster.body.height : 190;
                const antY = -bodyH / 2 - 10;  // sit just above the body top
                const half = PARTS.antenna.spacing / 2;
                const dx = params.dx || 0;
                const dy = params.dy || 0;
                const rightAnt = this.add.image(
                    CENTER_X + half + dx,
                    CENTER_Y + antY + dy, key);
                const leftAnt = this.add.image(
                    CENTER_X - half + dx,
                    CENTER_Y + antY + dy, key);
                this.applyTransforms(rightAnt, params);
                this.applyTransforms(leftAnt, params);
                this.monster.antennas = [leftAnt, rightAnt];
                return `Added ${params.color} ${params.size} antennas.`;
            }

            case 'get_monster_state': {
                const COLORS = ['blue', 'green', 'red', 'yellow', 'dark'];
                const state = {};

                if (this.monster.body) {
                    const key = this.monster.body.texture.key;  // body_${color}${shape}
                    const rest = key.slice('body_'.length);
                    const color = COLORS.find(c => rest.startsWith(c));
                    state.body = { color, shape: color ? rest.slice(color.length) : null };
                }
                if (this.monster.arms) {
                    const key = this.monster.arms[1].texture.key;  // arm_${color}${shape}
                    const rest = key.slice('arm_'.length);
                    const color = COLORS.find(c => rest.startsWith(c));
                    state.arms = { color, shape: color ? rest.slice(color.length) : null };
                }
                if (this.monster.legs) {
                    const key = this.monster.legs[1].texture.key;  // leg_${color}${shape}
                    const rest = key.slice('leg_'.length);
                    const color = COLORS.find(c => rest.startsWith(c));
                    state.legs = { color, shape: color ? rest.slice(color.length) : null };
                }
                if (this.monster.eyes) {
                    const key = this.monster.eyes[1].texture.key;  // eye_${style}
                    state.eyes = { style: key.slice('eye_'.length) };
                }
                if (this.monster.mouth) {
                    const key = this.monster.mouth.texture.key;  // mouth${shape} or mouth_${shape}
                    state.mouth = {
                        shape: key.startsWith('mouth_')
                            ? key.slice('mouth_'.length)
                            : key.slice('mouth'.length)
                    };
                }
                if (this.monster.antennas) {
                    const key = this.monster.antennas[1].texture.key;  // detail_${color}_antenna_${size}
                    const parts = key.split('_');  // ['detail', color, 'antenna', size]
                    state.antennas = { color: parts[1], size: parts[3] };
                }

                return JSON.stringify(state);
            }

            case 'build_monster': {
                if (!params.body) return 'Error: body is required.';
                this.clearMonster();
                const log = [];
                log.push(this.executeCommand('create_body', params.body));
                for (const part of ['arms', 'legs', 'eyes', 'mouth', 'antennas']) {
                    if (params[part]) {
                        log.push(this.executeCommand(
                            part === 'arms'   ? 'add_arms'
                          : part === 'legs'    ? 'add_legs'
                          : part === 'eyes'    ? 'add_eyes'
                          : part === 'mouth'   ? 'add_mouth'
                          :                      'add_antennas',
                            params[part]
                        ));
                    }
                }
                return log.join(' ');
            }

            default:
                return `Unknown command: ${command}`;
        }
    }
}