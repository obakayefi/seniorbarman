import {ReactNode} from "react";

export default function UserProvider({ children }: { children: ReactNode }) {
    return (
        <>{children}</>
    )
}