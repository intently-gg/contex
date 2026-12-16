import { useEffect, useState, useMemo } from "react"
import { useContractStore } from "@/stores/contractStore"
import { useABIStore } from "@/stores/abiStore"
import { usePersistedHydration } from "@/hooks/usePersistedHydration"
import { ContractView } from "./ContractView"
import { AddContractModal } from "./AddContractModal"
import { ABIManagerModal } from "./ABIManagerModal"
import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

export function ContractExplorer() {
  const { contracts, selectedAbiKey, setSelectedAbiKey } = useContractStore()
  const { abis } = useABIStore()
  const abisHydrated = usePersistedHydration(useABIStore.persist)
  const [isAddContractOpen, setIsAddContractOpen] = useState(false)
  const [isABIManagerOpen, setIsABIManagerOpen] = useState(false)

  useEffect(() => {
    // Initialize formState from sessionStorage
    const { initializeFormState } = useContractStore.getState()
    initializeFormState()
  }, [])


  const abiKeys = Object.keys(contracts).filter((key) => contracts[key].length > 0)
  const configError = abisHydrated
    && !!selectedAbiKey
    && (contracts[selectedAbiKey]?.length ?? 0) > 0
    && !abis[selectedAbiKey]?.abi

  const handleResetSession = () => {
    useContractStore.getState().resetSession()
  }

  const activeAbiKey = useMemo(() => {
    const keys = Object.keys(contracts).filter((key) => contracts[key].length > 0)
    if (keys.length === 0) return null
    if (!abisHydrated) {
      return selectedAbiKey && keys.includes(selectedAbiKey) ? selectedAbiKey : keys[0]
    }
    const healthyKeys = keys.filter((key) => abis[key]?.abi)
    if (selectedAbiKey && healthyKeys.includes(selectedAbiKey)) return selectedAbiKey
    if (selectedAbiKey && keys.includes(selectedAbiKey) && !abis[selectedAbiKey]?.abi) return null
    return healthyKeys[0] ?? null
  }, [contracts, selectedAbiKey, abis, abisHydrated])

  useEffect(() => {
    if (activeAbiKey && activeAbiKey !== selectedAbiKey) {
      setSelectedAbiKey(activeAbiKey)
    }
  }, [activeAbiKey, selectedAbiKey, setSelectedAbiKey])

  if (abiKeys.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <p className="text-muted-foreground mb-4">
          No contracts registered yet. Add your first contract to get started.
        </p>
        <Button onClick={() => setIsAddContractOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add Contract
        </Button>
        <AddContractModal
          open={isAddContractOpen}
          onOpenChange={setIsAddContractOpen}
        />
      </div>
    )
  }

  if (!configError && !activeAbiKey) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <p className="text-muted-foreground mb-4">
          No contract selected.
        </p>
        <Button onClick={() => setIsAddContractOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add Contract
        </Button>
        <AddContractModal
          open={isAddContractOpen}
          onOpenChange={setIsAddContractOpen}
        />
      </div>
    )
  }

  return (
    <div className="space-y-4 h-full flex flex-col min-h-0 overflow-hidden">
      <AlertDialog
        open={configError}
        onOpenChange={(open) => {
          if (open) return
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Configuration error</AlertDialogTitle>
            <AlertDialogDescription>
              A configuration error was encountered and this contex session will reset. Saved ABIs and contracts are kept. Some of them may need to be reconfigured.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={handleResetSession}>OK</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {!configError && activeAbiKey && <ContractView abiKey={activeAbiKey} />}
      <AddContractModal
        open={isAddContractOpen}
        onOpenChange={setIsAddContractOpen}
      />
      <ABIManagerModal
        open={isABIManagerOpen}
        onOpenChange={setIsABIManagerOpen}
      />
    </div>
  )
}

