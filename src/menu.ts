// Render outside the player so the hero artwork can't clip the popup.
export function choiceMenu(
  trigger: HTMLButtonElement,
  options: string[],
  initial: number,
  check: string,
  change: (index: number) => void,
) {
  let selected = options[initial] ? initial : 0
  const caption = trigger.querySelector('span')!
  caption.textContent = options[selected]
  trigger.setAttribute('aria-haspopup', 'listbox')
  trigger.setAttribute('aria-expanded', 'false')
  const menu = document.createElement('div')
  menu.className = 'choices'
  menu.id = trigger.id + 'List'
  menu.setAttribute('role', 'listbox')
  menu.setAttribute('aria-labelledby', trigger.id)
  trigger.setAttribute('aria-controls', menu.id)
  const items = options.map((text, i) => {
    const item = document.createElement('button')
    item.tabIndex = -1
    item.setAttribute('role', 'option')
    item.innerHTML = text + check
    item.onclick = () => {
      close()
      if (selected === i) return
      caption.textContent = text
      selected = i
      change(i)
    }
    menu.append(item)
    return item
  })
  function close() {
    if (!menu.isConnected) return
    menu.remove()
    trigger.setAttribute('aria-expanded', 'false')
    trigger.focus({ preventScroll: true })
  }
  function open() {
    trigger.setAttribute('aria-expanded', 'true')
    items.forEach((item, i) => item.setAttribute('aria-selected', String(i === selected)))
    document.body.append(menu)
    const rect = trigger.getBoundingClientRect()
    menu.style.left =
      Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, rect.left - 12)) + 'px'
    menu.style.top =
      (rect.bottom + 8 + menu.offsetHeight <= innerHeight
        ? rect.bottom + 6
        : rect.top - menu.offsetHeight - 6) + 'px'
    items[selected].focus({ preventScroll: true })
  }
  trigger.onclick = () => (menu.isConnected ? close() : open())
  trigger.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      open()
    }
  }
  menu.onkeydown = (e) => {
    e.stopPropagation()
    if (e.key === 'Tab') return close()
    e.preventDefault()
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    switch (e.key) {
      case 'Escape':
        close()
        break
      case 'Enter':
      case ' ':
        items[index]?.click()
        break
      case 'Home':
        items[0].focus()
        break
      case 'End':
        items.at(-1)!.focus()
        break
      case 'ArrowDown':
      case 'ArrowUp':
        items[(index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus()
    }
  }
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!menu.contains(e.target as Node) && !trigger.contains(e.target as Node)) close()
    },
    true,
  )
  window.addEventListener('blur', close)
  window.addEventListener('resize', close)
  window.addEventListener('scroll', close)
  return {
    get selectedIndex() {
      return selected
    },
    get value() {
      return options[selected]
    },
  }
}
