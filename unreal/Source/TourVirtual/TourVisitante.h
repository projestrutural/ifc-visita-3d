// O visitante: anda com WASD ou as setas, olha com o mouse e corre com Shift.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "GameFramework/GameModeBase.h"
#include "TourVisitante.generated.h"

class ATourCena;
class UCameraComponent;

UCLASS()
class ATourVisitante : public ACharacter
{
	GENERATED_BODY()

public:
	ATourVisitante();
	virtual void BeginPlay() override;
	virtual void Tick(float Segundos) override;
	virtual void SetupPlayerInputComponent(UInputComponent* Entrada) override;

private:
	UPROPERTY() TObjectPtr<UCameraComponent> Camera;
	UPROPERTY() TObjectPtr<ATourCena> Cena;
	bool bEntrou = false;

	void Frente(float V);
	void Lado(float V);
	void VirarTecla(float V);
	void Correr();
	void Andar();
};

UCLASS()
class ATourModo : public AGameModeBase
{
	GENERATED_BODY()

public:
	ATourModo();
};
