// Lê a cena que o Tour virtual deixou no navegador e a monta. O formato está em src/lib/visit/cena.ts; mude os dois juntos.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "TourCena.generated.h"

class UDirectionalLightComponent;
class USkyLightComponent;
class USkyAtmosphereComponent;
class UProceduralMeshComponent;
class UMaterialInterface;
class FJsonObject;

UCLASS()
class ATourCena : public AActor
{
	GENERATED_BODY()

public:
	ATourCena();
	virtual void Tick(float Segundos) override;

	/** Verdadeiro quando tudo foi montado e o chão já segura os pés. */
	bool Pronta() const { return bPronta; }
	FVector Pes = FVector::ZeroVector;
	float Giro = 0.f;

private:
	UPROPERTY() TObjectPtr<UDirectionalLightComponent> Sol;
	UPROPERTY() TObjectPtr<USkyLightComponent> Ceu;
	UPROPERTY() TObjectPtr<USkyAtmosphereComponent> Atmosfera;
	UPROPERTY() TArray<TObjectPtr<UMaterialInterface>> Materiais;
	UPROPERTY() TArray<TObjectPtr<UProceduralMeshComponent>> Malhas;

	TArray<uint8> Bytes;
	TSharedPtr<FJsonObject> Cabeca;
	int64 Base = 0;
	int32 Proxima = 0;
	float Espera = 0.f;
	bool bPronta = false;
	bool bFalhou = false;

	bool Abrir();
	void CriarMateriais();
	void CriarMalha(int32 Qual);
	void Avisar(const FString& Texto, bool bErro = false) const;
};
