import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createInputDevice, isGamepad } from '../lib/input-device.js'

const InputContext = createContext(null)

export function InputProvider({ children }) {
  const [device, setDevice] = useState(() => matchMedia('(pointer: coarse)').matches ? 'touch' : 'pointer')
  const [input] = useState(() => createInputDevice(device, setDevice))
  useEffect(() => input.bind(), [input])
  return <InputContext.Provider value={{ input, device, pad: isGamepad(device) }}>{children}</InputContext.Provider>
}

export const useInput = () => useContext(InputContext)

export function useControllerLayer(handler) {
  const { input } = useInput()
  const ref = useRef(handler)
  ref.current = handler
  useLayoutEffect(() => input.listen(frame => ref.current(frame)), [input])
}

const xbox = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS']
const sony = ['×', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3']
export const buttonName = (device, index) => (device === 'ps' ? sony : xbox)[index]

export function PadKey({ index }) {
  const { device, pad } = useInput()
  if (!pad) return null
  return <kbd aria-hidden="true" data-button={index} data-device={device}>{buttonName(device, index)}</kbd>
}
