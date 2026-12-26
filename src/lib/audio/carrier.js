export function carrierCue(mixer, name, pan, level) {
  switch (name) {
    case 'withdraw':
      mixer.play('flyby', 'air', 0.41, 0.93, -0.7, 0)
      mixer.play('skim', 'air', 0.35, 0.75, 0.72, 0.32)
      mixer.play('scan', 'alerts', 0.32, 0.65, 0, 0.64)
      break
    case 'carrier':
      mixer.signal(130, 32, 0.23, 1.46, 0, 0, 'world')
      mixer.play('rumble', 'world', 0.56, 0.88, 0, 0)
      mixer.play('flyby', 'air', 0.37, 0.64, -0.48, 0.11)
      mixer.play('ignition', 'world', 0.27, 0.63, 0.42, 0.36)
      break
    case 'enginePass':
      mixer.play('flyby', 'air', 0.51, 0.58, 0.78, 0)
      mixer.play('rumble', 'world', 0.39, 0.68, -0.56, 0.11)
      break
    case 'shieldReady':
      mixer.play('arc', 'world', 0.38, 0.57, 0, 0)
      mixer.play('shield', 'alerts', 0.51, 0.7, 0, 0.04)
      mixer.signal(194, 51, 0.15, 1.1, 0, 0, 'world')
      break
    case 'chargeField':
      for (const side of [-1, 1]) {
        mixer.play('arc', 'world', 0.26, 0.68, side * 0.56, 0.12)
        mixer.signal(100, 1230 + 24 * side, 0.066, 0.95, 0, side * 0.7)
      }
      mixer.play('shield', 'alerts', 0.36, 0.72, 0, 0.32)
      break
    case 'acquire':
      mixer.signal(1420, 1830, 0.104, 0.1, 0, 0)
      mixer.signal(1420, 2160, 0.104, 0.135, 0.15, 0)
      mixer.play('scan', 'alerts', 0.19, 1.35, 0, 0)
      break
    case 'drone':
      mixer.play('seat', 'world', 0.37 * level, 1.55, pan, 0)
      mixer.play('skim', 'air', 0.43 * level, 1.32, pan, 0.12)
      break
    case 'sector':
      mixer.play('arc', 'world', 0.58, 1.08, pan, 0.06)
      mixer.signal(850, 72, 0.115, 0.42, 0.02, pan)
      mixer.play('minor', 'alerts', 0.3, 1.13, 0, 0.32)
      break
    case 'breach':
      mixer.play('arc', 'world', 0.63, 0.67, -0.38, 0)
      mixer.play('crack', 'world', 0.48, 1.47, 0.4, 0.12)
      mixer.signal(2100, 46, 0.105, 0.81, 0, 0)
      mixer.play('major', 'alerts', 0.41, 0.94, 0, 0.52)
      break
    case 'collapse':
      mixer.play('crack', 'world', 0.69, 0.72, 0, 0)
      mixer.play('burst', 'world', 0.56, 0.69, -0.47, 0.37)
      mixer.play('destroy', 'world', 0.55, 0.83, 0.57, 0.79)
      mixer.signal(183, 28, 0.23, 2.1, 0.05, 0, 'world')
      break
    case 'victory':
      mixer.play('destroy', 'world', 0.71, 0.71, 0, 0)
      mixer.play('rumble', 'world', 0.64, 1.2, 0, 0.16)
      mixer.signal(111, 29, 0.28, 1.4, 0, 0, 'world')
      mixer.play('epic', 'promotion', 0.64, 0.89, 0, 0.58)
      break
    default:
      return false
  }
  return true
}
