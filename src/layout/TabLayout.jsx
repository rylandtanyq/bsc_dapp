import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import '../App.css'
import { tabConfig } from '../router/tabConfig.js'

function TabLayout() {
  const [keyboardOffset, setKeyboardOffset] = useState(0)
  const visibleTabs = tabConfig.filter((tab) => tab?.path)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) {
      return undefined
    }

    const { visualViewport } = window
    let maxViewportBottom = visualViewport.height + visualViewport.offsetTop
    let resetTimer = 0

    const isTextInputFocused = () => {
      const activeElement = document.activeElement
      if (!activeElement) return false

      return (
        activeElement.tagName === 'INPUT' ||
        activeElement.tagName === 'TEXTAREA' ||
        activeElement.tagName === 'SELECT' ||
        activeElement.isContentEditable
      )
    }

    const resetKeyboardOffset = () => {
      window.clearTimeout(resetTimer)
      resetTimer = window.setTimeout(() => {
        maxViewportBottom = visualViewport.height + visualViewport.offsetTop
        setKeyboardOffset(0)
      }, 120)
    }

    const updateKeyboardOffset = () => {
      const viewportBottom = visualViewport.height + visualViewport.offsetTop
      maxViewportBottom = Math.max(maxViewportBottom, viewportBottom)

      const nextKeyboardOffset = isTextInputFocused()
        ? Math.max(0, maxViewportBottom - viewportBottom)
        : 0
      setKeyboardOffset(nextKeyboardOffset)
    }

    updateKeyboardOffset()
    visualViewport.addEventListener('resize', updateKeyboardOffset)
    visualViewport.addEventListener('scroll', updateKeyboardOffset)
    window.addEventListener('orientationchange', updateKeyboardOffset)
    window.addEventListener('focusout', resetKeyboardOffset)
    window.addEventListener('blur', resetKeyboardOffset)
    document.addEventListener('visibilitychange', resetKeyboardOffset)

    return () => {
      window.clearTimeout(resetTimer)
      visualViewport.removeEventListener('resize', updateKeyboardOffset)
      visualViewport.removeEventListener('scroll', updateKeyboardOffset)
      window.removeEventListener('orientationchange', updateKeyboardOffset)
      window.removeEventListener('focusout', resetKeyboardOffset)
      window.removeEventListener('blur', resetKeyboardOffset)
      document.removeEventListener('visibilitychange', resetKeyboardOffset)
    }
  }, [])

  return (
    <div className="app-shell">
      <main className="app-main">
        <Outlet />
      </main>

      <div
        className="tabbar-wrap"
        style={{ '--keyboard-offset': `${keyboardOffset}px` }}
      >
        <nav
          className="tabbar"
          aria-label="底部导航"
          style={{ '--tab-count': visibleTabs.length }}
        >
          {visibleTabs.map((tab) => (
            <NavLink
              key={tab.path}
              to={tab.path}
              className={({ isActive }) =>
                `tabbar__item${isActive ? ' is-active' : ''}`
              }
            >
              <i
                className={`iconfont ${tab.icon} tabbar__icon ${tab.iconClassName || ''}`}
                aria-hidden="true"
              ></i>
              <span className="tabbar__label">{tab.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}

export default TabLayout
