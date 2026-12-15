// 072dec6 ? BattleScene, orb path only.
import Phaser from 'phaser';
import { world } from '/src/game/data.ts';
const dir = { monster: 1, human: -1 };
const projectileTexture = {
    orb: 'fx-orb', arrow: 'fx-arrow', fire: 'fx-fire', curse: 'fx-curse', charm: 'fx-charm', heal: 'fx-heal',
};
const projectileTint = {
    orb: 0xe0a0ff, arrow: 0xffdfad, fire: 0xff984d, curse: 0x68eba5, charm: 0xff7ab0, heal: 0x7ae8ff,
};
const swordEffect = { mark: 'slash', color: 0xffedcf, lunge: 4 };
const meleeEffect = {
    slime: { mark: 'impact', color: 0x8abaff, lunge: 3 },
    goblin: { mark: 'thrust', color: 0xffd995, lunge: 3 },
    mimic: { mark: 'impact', color: 0xffd27a, lunge: 3, heavy: true },
    werecat: { mark: 'downClaw', color: 0xffb3e5, lunge: 4, heavy: true },
    gargoyle: { mark: 'downClaw', color: 0xffb3e5, lunge: 2, heavy: true },
    vampire: { mark: 'vampirePunchImpact', color: 0xf0aecb, lunge: 2, heavy: true },
    shieldbearer: { mark: 'impact', color: 0xc6d6f6, lunge: 3, heavy: true },
};
export class Legacy {
    fireOrb(x0, y0, x1, y1, travelMs) {
        const add = Phaser.BlendModes.ADD;
        const flash = this.add.image(x0, y0, 'fx-glow').setDepth(9_010).setBlendMode(add).setScale(0.4);
        this.tweens.add({ targets: flash, scale: 1.3, alpha: 0, duration: 160, onComplete: () => flash.destroy() });
        const glow = this.add.image(x0, y0, 'fx-glow').setDepth(8_990).setBlendMode(add).setAlpha(0.85);
        const orb = this.add.image(x0, y0, 'fx-orb').setDepth(9_000);
        let lastTrail = -Infinity;
        this.tweens.add({
            targets: [glow, orb], x: x1, y: y1, duration: travelMs,
            onUpdate: (_tween, target) => {
                if (target !== orb)
                    return;
                const now = this.time.now;
                glow.setScale(0.85 + 0.2 * Math.sin(now / 35));
                if (now - lastTrail < 28)
                    return;
                lastTrail = now;
                const trail = this.add.image(Math.round(orb.x), Math.round(orb.y) + Phaser.Math.Between(-2, 2), 'fx-spark')
                    .setDepth(8_980).setBlendMode(add);
                this.tweens.add({ targets: trail, alpha: 0, scale: 0.4, duration: 240, onComplete: () => trail.destroy() });
            },
            onComplete: () => { glow.destroy(); orb.destroy(); },
        });
    }
    playChainArcs(points) {
        const add = Phaser.BlendModes.ADD;
        for (let i = 1; i < points.length; i++) {
            const from = points[i - 1];
            const to = points[i];
            const x1 = Math.round(from.x);
            const y1 = this.contactY(from.lane);
            const x2 = Math.round(to.x);
            const y2 = this.contactY(to.lane);
            const delay = (i - 1) * 45;
            this.time.delayedCall(delay, () => {
                const g = this.add.graphics().setDepth(9_195).setBlendMode(add);
                const mx = Math.round((x1 + x2) / 2);
                const my = Math.round((y1 + y2) / 2) + (i % 2 ? -7 : 7);
                g.lineStyle(5, 0xc76dff, 0.6);
                g.beginPath().moveTo(x1, y1).lineTo(mx, my).lineTo(x2, y2).strokePath();
                g.lineStyle(2, 0xfff5c4, 1);
                g.beginPath().moveTo(x1, y1).lineTo(mx, my).lineTo(x2, y2).strokePath();
                this.tweens.add({ targets: g, alpha: 0, duration: 240, onComplete: () => g.destroy() });
                const bloom = this.add.image(x2, y2, 'fx-glow').setDepth(9_190).setBlendMode(add).setTint(0xe09eff).setScale(0.45);
                this.tweens.add({ targets: bloom, scale: 1.8, alpha: 0, duration: 240, onComplete: () => bloom.destroy() });
                this.impactRing(x2, y2, 0xffe9a6, 1.2);
                this.impactBits(x2, y2, 0xfbe294, 'fx-spark');
            });
        }
    }
    impactBits(x, y, color, texture) {
        for (let i = 0; i < 5; i++) {
            const angle = i * Math.PI * 2 / 5 + Math.random() * 0.5;
            const distance = Phaser.Math.Between(7, 13);
            const bit = this.add.image(x, y, texture).setTint(color).setDepth(9_170);
            this.tweens.add({
                targets: bit, x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance - 3,
                alpha: 0, duration: 235, ease: 'Quad.Out', onComplete: () => bit.destroy(),
            });
        }
    }
    showImpact(event) {
        const { projectile } = event;
        const x = Math.round(event.x);
        const faceHit = event.attackerType === 'vampire' && event.targetLane !== null;
        const y = this.contactY(event.targetLane) - (faceHit ? 14 : 0);
        const hit = event.victims.length > 0 || event.hitBase;
        const melee = projectile === 'melee';
        const style = meleeEffect[event.attackerType] ?? swordEffect;
        const color = melee ? style.color : projectileTint[projectile];
        if (!this.reducedMotion) {
            this.orbBurst(x, y);
            if (event.chainPoints && event.chainPoints.length > 1) {
                this.playChainArcs(event.chainPoints);
            }
        }
        // The impact feedback is shared by every hit. The attack's VFX above identifies its source.
        const elapsed = this.battle.elapsedMs;
        const chainDamage = event.chainPoints
            ? new Map(event.chainPoints.map((pt) => [pt.id, pt.damage]))
            : undefined;
        for (const id of event.victims) {
            const view = this.views.get(id);
            if (!view)
                continue;
            if (projectile === 'heal') {
                if (!this.reducedMotion) {
                    const plus = this.add.image(view.sprite.x, view.sprite.y - view.height, 'fx-heal').setDepth(9_200).setScale(0.9);
                    this.tweens.add({ targets: plus, y: view.sprite.y - view.height - 10, alpha: 0, duration: 520, onComplete: () => plus.destroy() });
                }
                continue;
            }
            view.kickX = this.reducedMotion ? 0 : dir[event.side] * 3;
            view.kickAt = elapsed;
            view.hitAt = elapsed;
            this.damageNumber(view.sprite.x, view.sprite.y - view.height + 4, chainDamage?.get(id) ?? event.damage, event.crit);
            if (projectile === 'charm' && !this.reducedMotion) {
                const top = view.sprite.y - view.height;
                const heart = this.add.image(view.sprite.x, top, 'fx-heartMini').setDepth(9_200);
                this.tweens.add({ targets: heart, y: top - 9, alpha: 0, duration: 570, onComplete: () => heart.destroy() });
            }
        }
        if (event.hitBase) {
            const target = event.side === 'monster' ? 'human' : 'monster';
            this.damageNumber(world.baseX[target], world.groundY - 60, event.damage, event.crit);
        }
        // 치명타: 데미지 숫자는 빨갛게(damageNumber), 화면은 어지럽지 않게 짧고 가볍게 흔든다 (0.3초에 한 번까지)
        if (event.crit && (event.victims.length > 0 || event.hitBase) && !this.reducedMotion) {
            const now = performance.now();
            if (now - this.lastCritShakeAt >= 300) {
                this.lastCritShakeAt = now;
                this.cameras.main.shake(100, 0.0025);
            }
        }
        if (!hit)
            return;
        const add = Phaser.BlendModes.ADD;
        if (!this.reducedMotion) {
            const bloomScale = melee ? (style.heavy ? 1.55 : 1.05) : 1.4;
            const bloom = this.add.image(x, y, 'fx-glow').setDepth(9_185).setBlendMode(add).setTint(color).setScale(0.35);
            this.tweens.add({ targets: bloom, scale: bloomScale, alpha: 0, duration: 220, ease: 'Quad.Out', onComplete: () => bloom.destroy() });
        }
        const spark = this.add.image(x, y, 'fx-spark').setDepth(9_190).setBlendMode(add).setScale(melee && style.heavy ? 2.2 : 1.8);
        this.tweens.add({ targets: spark, alpha: 0, scale: 0.6, duration: 150, onComplete: () => spark.destroy() });
        if (this.reducedMotion)
            return;
        if (projectile !== 'orb' && projectile !== 'charm') {
            const bits = projectile === 'fire' || projectile === 'curse'
                ? `fx-${projectile}`
                : 'fx-spark';
            this.impactBits(x, y, color, bits);
        }
        const real = performance.now();
        if (real - this.lastHitStopAt >= 220) {
            this.lastHitStopAt = real;
            this.hitStopUntil = real + (event.attackerType === 'vampire' ? 55 : 45);
        }
    }
}
