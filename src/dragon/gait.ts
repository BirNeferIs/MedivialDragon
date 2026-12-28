const TAU = Math.PI * 2
export const thighLength = 0.46
export const shinLength = 0.458
const bound = (x: number) => Math.max(-1, Math.min(1, x))

/** The stance interval is the time required to pass over a planted foot.
 * During flight the leg folds beneath the thigh before extending for impact. */
export class Gait {
  private phase = 0
  private moving = 0
  private signed = 0
  private run = 0
  private stance = 0.3
  private span = 0
  hip = 0.974
  pulse = 0
  lean = 0
  swing = 0
  contact = 0

  advance(dt: number, speed: number, reset = false) {
    const pace = Math.min(10, Math.abs(speed))
    const old = reset ? 0 : this.phase
    const weight = reset ? 1 : 1 - Math.exp(-Math.max(0, dt) * 17)
    this.signed += (Math.sign(speed) - this.signed) * weight
    this.moving += (Math.min(1, pace / 4) - this.moving) * weight
    this.run += (Math.max(0, pace / 5 - 1) - this.run) * weight
    const rate = 1.79 + 0.55 * this.run
    this.phase = (old + dt * rate * Math.min(1, pace / 5)) % 1
    const contactA = this.phase < old,
      contactB = old < 0.5 && this.phase >= 0.5
    this.contact = reset || pace === 0 ? 0 : contactA ? -1 : contactB ? 1 : 0
    this.stance = 0.309 - 0.105 * this.run
    this.span = (this.signed * this.stance * (5 + 5 * this.run)) / rate
    const theta = TAU * (this.phase - 0.5 * this.stance)
    this.pulse = -Math.cos(2 * theta) * this.moving
    this.swing = Math.sin(theta) * this.signed
    this.lean = this.signed * (0.117 + 0.118 * this.run)
    this.hip = 0.974 - 0.075 * this.moving + this.pulse * (0.048 + 0.039 * this.run)
  }
  leg(side: number) {
    const p = (this.phase + (side > 0 ? 0.5 : 0)) % 1
    const u = Math.max(0, (p - this.stance) / (1 - this.stance))
    const lifted = Math.sin(Math.PI * u) ** 1.86
    const stride = p < this.stance ? p / this.stance : 1 - u * u * (3 - 2 * u)
    const z = (stride - 0.5) * this.span + 0.016 * (1 - this.moving)
    const lift = lifted * this.moving * (0.24 + 0.04 * this.run)
    const drop = this.hip - 0.115 - lift
    const d = Math.min(Math.hypot(z, drop), thighLength + shinLength - 0.0001)
    const thigh =
      Math.atan2(-z, drop) +
      Math.acos(bound((d * d + thighLength ** 2 - shinLength ** 2) / (2 * d * thighLength)))
    const knee = -Math.acos(
      bound((d * d - thighLength ** 2 - shinLength ** 2) / (2 * thighLength * shinLength)),
    )
    const tilt = lifted * this.signed * (0.4 * Math.sin(TAU * u) - 0.27)
    return { thigh, knee, ankle: tilt - thigh - knee, lift, z, stance: p < this.stance }
  }
}
