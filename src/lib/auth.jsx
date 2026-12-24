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

// Keeps track of who is logged in (session) and their profile (name, role, area).
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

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

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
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

  return (
    <AuthContext.Provider value={{ session, user: session?.user ?? null, profile, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
