// Gestures are pure functions of time over NAMED joints. They know nothing about meshes,
// so any rig that exposes the joint names in JOINT_NAMES can play them.
//
// pose(t, ctx) -> { rot: { jointName: [x, y, z] }, rootY?: number }
//   rot values are offsets (radians) added to the joint's rest rotation.
//   Joints a gesture does not mention keep following the idle layer.
// ctx = { reduced: boolean }  (prefers-reduced-motion)
//
// Axis cheat-sheet (avatar faces +Z, its left is +X, limbs hang along -Y):
//   shoulder z: left arm raises sideways with +z, right arm with -z   (side sign s: l=+1, r=-1)
//   shoulder/elbow/hip x: negative swings forward, positive backward
//   head/neck x: positive nods the face down
import { smoothstep } from './ease.js';

const TAU = Math.PI * 2;

/** Always-on layer: breathing and a slight sway. */
export function idle(time, ctx) {
  const m = ctx.reduced ? 0.25 : 1;
  const sway = ctx.reduced ? 0 : 1;
  const breath = Math.sin((TAU * time) / 4.2);
  const slow = Math.sin((TAU * time) / 7.3);
  const drift = Math.sin((TAU * time) / 11.1);
  return {
    rot: {
      hips: [0, 0, 0.012 * slow * sway],
      spine: [0.018 * breath * m, 0, -0.01 * slow * sway],
      neck: [-0.008 * breath * m, 0.03 * drift * sway, 0],
      head: [-0.01 * breath * m, 0.04 * drift * sway, 0],
      shoulder_l: [0, 0, 0.012 * breath * m],
      shoulder_r: [0, 0, -0.012 * breath * m],
      elbow_l: [-0.1, 0, 0],
      elbow_r: [-0.1, 0, 0],
    },
  };
}

const wave = {
  duration: 2.8, fadeIn: 0.4, fadeOut: 0.5,
  pose(t, ctx) {
    const a = ctx.reduced ? 0.4 : 1;
    const osc = Math.sin(TAU * 2.1 * t) * smoothstep(0.35, 0.8, t);
    return {
      rot: {
        shoulder_r: [0, 0, -1.35],
        elbow_r: [0, 0, -(0.95 + 0.4 * a * osc)],
        wrist_r: [0, 0, -0.25 * a * osc],
        spine: [0, -0.05, 0],
        head: [0, 0, -0.06],
      },
    };
  },
};

const nod = {
  duration: 1.7, fadeIn: 0.2, fadeOut: 0.35,
  pose(t, ctx) {
    const a = ctx.reduced ? 0.5 : 1;
    const tt = Math.min(t, 1.25);
    const dip = 0.5 - 0.5 * Math.cos(TAU * 1.6 * tt); // two smooth nods, ends at 0
    return { rot: { head: [0.3 * a * dip, 0, 0], neck: [0.12 * a * dip, 0, 0] } };
  },
};

const think = {
  duration: 3.4, fadeIn: 0.65, fadeOut: 0.65,
  pose(t, ctx) {
    const a = ctx.reduced ? 0.3 : 1;
    const tilt = Math.sin(TAU * t / 3.0) * a;
    return {
      rot: {
        shoulder_r: [-0.8, 0, 0.8],
        elbow_r: [-2.4, 0, 0.5],
        wrist_r: [-0.3, 0, 0],
        spine: [0.04, 0.04, 0],
        neck: [0.05, 0, 0.04],
        head: [0.1, 0.12 + 0.04 * tilt, 0.1 + 0.03 * tilt],
      },
    };
  },
};

const success = {
  duration: 3.2, fadeIn: 0.45, fadeOut: 0.65,
  pose(t, ctx) {
    const hopping = smoothstep(0.4, 0.6, t) * (1 - smoothstep(2.2, 2.4, t));
    const hop = ctx.reduced ? 0 : Math.abs(Math.sin(Math.PI * 2.2 * (t - 0.4))) * hopping;
    const bend = ctx.reduced ? 0 : 0.28 * (1 - hop) * hopping; // knees give on landing
    const cheer = ctx.reduced ? 0 : Math.sin(TAU * 3 * t) * 0.06 * hopping;
    return {
      rootY: 0.06 * hop,
      rot: {
        shoulder_l: [-0.05, 0, 2.75 + cheer],
        shoulder_r: [-0.05, 0, -(2.75 + cheer)],
        elbow_l: [0, 0, 0.15],
        elbow_r: [0, 0, -0.15],
        wrist_l: [0, 0, 0.1],
        wrist_r: [0, 0, -0.1],
        spine: [-0.06, 0, 0],
        head: [-0.15, 0, 0],
        hip_l: [-bend, 0, 0], hip_r: [-bend, 0, 0],
        knee_l: [2 * bend, 0, 0], knee_r: [2 * bend, 0, 0],
        ankle_l: [-bend, 0, 0], ankle_r: [-bend, 0, 0],
      },
    };
  },
};

export const GESTURES = { wave, nod, think, success };
export const GESTURE_NAMES = Object.keys(GESTURES);
