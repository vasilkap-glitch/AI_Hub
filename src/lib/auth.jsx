import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase'

const AuthContext = createContext(null)

// Roles by rank: a higher role has all the rights of the lower ones.
const ROLE_RANKS = { employee: 1, manager: 2, reviewer: 3, admin: 4 }

// "At least": hasRole(profile, 'manager') is true for manager, reviewer and admin.
// user is anything with a role: a profile, or { role }. No user or an unknown role gives false.
// This only decides what the interface shows; the database enforces the real rules.
export function hasRole(user, role) {
  return (ROLE_RANKS[user?.role] ?? 0) >= ROLE_RANKS[role]
}

// Recovery: the user opened the link from the "Forgot password?" email. That link logs them in, so until
// they set a new password the app keeps them on /reset-password (see App.jsx). Supabase reports it only once,
// with the PASSWORD_RECOVERY event; the user's id is remembered so a refresh or a new tab does not skip it.
const RECOVERY_KEY = 'ai-hub-recovery-user'

function readRecoveryUser() {
  try {
    return localStorage.getItem(RECOVERY_KEY)
  } catch {
    return null // storage is blocked in this browser: recovery then lasts until the page is refreshed
  }
}

function storeRecoveryUser(userId) {
  try {
    if (userId) localStorage.setItem(RECOVERY_KEY, userId)
    else localStorage.removeItem(RECOVERY_KEY)
  } catch {
    // see readRecoveryUser
  }
}

// Keeps track of who is logged in (session) and their profile (name, role, area).
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [recoveryUser, setRecoveryUser] = useState(readRecoveryUser)

  const loadProfile = useCallback(async (userId) => {
    if (!userId) {
      setProfile(null)
      return
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, area_id, areas(name_en, departments(name_en))')
      .eq('id', userId)
      .single()
    setProfile(error ? null : data)
  }, [])

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      await loadProfile(data.session?.user.id)
      if (active) setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession)
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_OUT') {
        const userId = event === 'PASSWORD_RECOVERY' ? (newSession?.user.id ?? null) : null
        storeRecoveryUser(userId)
        setRecoveryUser(userId)
      }
      // Do not await Supabase calls inside this callback; schedule the profile load instead.
      setTimeout(() => loadProfile(newSession?.user.id), 0)
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [loadProfile])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setProfile(null)
  }, [])

  const user = session?.user ?? null
  const recovery = Boolean(user) && user.id === recoveryUser

  return (
    <AuthContext.Provider value={{ session, user, profile, loading, recovery, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
