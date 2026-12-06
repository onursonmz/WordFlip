import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { auth, googleProvider, db } from '../config/firebase';
import { signInWithPopup, signOut, onAuthStateChanged, GoogleAuthProvider, signInWithCredential, deleteUser } from 'firebase/auth';
import { doc, setDoc, deleteDoc, onSnapshot } from 'firebase/firestore';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';

const AuthContext = createContext();

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

const getRandomColor = () => {
    const colors = ['#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981', '#06b6d4', '#3b82f6', '#8b5cf6', '#d946ef', '#f43f5e'];
    return colors[Math.floor(Math.random() * colors.length)];
};

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [userData, setUserData] = useState(null);
    const [loading, setLoading] = useState(true);
    const deletingRef = useRef(false);

    useEffect(() => {
        const isGuestMode = localStorage.getItem('wordflip_guest_mode') === 'true';

        if (isGuestMode) {
            const guestUser = { uid: 'guest-local', displayName: 'Misafir Öğrenci', isGuest: true };
            setUser(guestUser);
            setUserData({ ...guestUser, color: '#94a3b8' });
            setLoading(false);
            return;
        }

        let unsubData = null;
        const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
            if (unsubData) {
                unsubData();
                unsubData = null;
            }
            if (firebaseUser) {
                setUser(firebaseUser);
                const userRef = doc(db, 'users', firebaseUser.uid);

                unsubData = onSnapshot(userRef, async (docSnap) => {
                    if (docSnap.exists()) {
                        setUserData(docSnap.data());
                    } else if (!deletingRef.current) {
                        const newUserData = {
                            uid: firebaseUser.uid,
                            displayName: firebaseUser.displayName || 'Kullanıcı',
                            email: firebaseUser.email,
                            photoURL: firebaseUser.photoURL,
                            color: getRandomColor()
                        };
                        setUserData(newUserData);
                        try {
                            await setDoc(userRef, newUserData);
                        } catch (error) {
                            console.error('Kullanıcı kaydı oluşturulamadı:', error);
                        }
                    }
                    setLoading(false);
                }, (error) => {
                    console.error('Kullanıcı verisi alınamadı:', error);
                    setLoading(false);
                });
            } else {
                setUser(null);
                setUserData(null);
                setLoading(false);
            }
        });

        return () => {
            unsubscribe();
            if (unsubData) unsubData();
        };
    }, []);

    const signInWithGoogle = async () => {
        localStorage.removeItem('wordflip_guest_mode');
        try {
            if (Capacitor.isNativePlatform()) {
                // Android APK: Telefon’un kendi Google hesap seçiciyi aç
                const result = await FirebaseAuthentication.signInWithGoogle();
                if (result.credential) {
                    const credential = GoogleAuthProvider.credential(result.credential.idToken);
                    await signInWithCredential(auth, credential);
                }
            } else {
                // Web: Klasik popup kullan
                await signInWithPopup(auth, googleProvider);
            }
        } catch (error) {
            console.error('Login Error:', error);
            if (error.code !== 'auth/popup-cancelled') {
                throw error;
            }
        }
    };

    const loginAsGuest = () => {
        localStorage.setItem('wordflip_guest_mode', 'true');
        window.location.reload();
    };

    const logout = async () => {
        if (user?.isGuest) {
            localStorage.removeItem('wordflip_guest_mode');
            window.location.reload();
        } else {
            if (Capacitor.isNativePlatform()) {
                try { await FirebaseAuthentication.signOut(); } catch { /* yoksay */ }
            }
            await signOut(auth);
        }
    };

    // Kelime/klasör verileri WordContext.deleteAllPersonalData ile önceden silinmelidir.
    // Bu fonksiyon kullanıcı kaydını ve Firebase hesabını siler.
    const deleteAccount = async () => {
        if (!user) return;
        if (user.isGuest) {
            localStorage.removeItem('wordflip_guest_mode');
            window.location.reload();
            return;
        }
        deletingRef.current = true;
        try {
            await deleteDoc(doc(db, 'users', user.uid));
        } catch (error) {
            console.error('Kullanıcı kaydı silinemedi:', error);
        }
        try {
            await deleteUser(auth.currentUser);
        } catch (error) {
            // Uzun süredir giriş yapılmadıysa Firebase yeniden giriş ister; veriler zaten silindi, çıkış yapıyoruz.
            console.error('Firebase hesabı silinemedi:', error);
            await logout();
        } finally {
            deletingRef.current = false;
        }
    };

    return (
        <AuthContext.Provider value={{ user, userData, loading, signInWithGoogle, loginAsGuest, logout, deleteAccount }}>
            {!loading && children}
        </AuthContext.Provider>
    );
};
